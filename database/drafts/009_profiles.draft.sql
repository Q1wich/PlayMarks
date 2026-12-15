BEGIN;
CREATE TABLE IF NOT EXISTS playmarks_private.deleted_auth (digest text PRIMARY KEY);
ALTER TABLE playmarks_private.deleted_auth ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION playmarks_private.prevent_reprovision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.auth_user_id::text,5193));
 IF EXISTS(SELECT FROM playmarks_private.deleted_auth WHERE digest=md5(NEW.auth_user_id::text)) THEN
  RAISE EXCEPTION USING ERRCODE='PF404', MESSAGE='profile_not_found';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION playmarks_private.prevent_reprovision() FROM PUBLIC;
DROP TRIGGER IF EXISTS prevent_reprovision ON public.users;
CREATE TRIGGER prevent_reprovision BEFORE INSERT ON public.users FOR EACH ROW EXECUTE FUNCTION playmarks_private.prevent_reprovision();
CREATE OR REPLACE FUNCTION playmarks_private.public_profile(p_id uuid,p_page int) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('id',u.id,'nickname',CASE WHEN u.blocked_at IS NULL THEN u.nickname ELSE 'Заблокований гравець' END,
  'avatarPath',CASE WHEN u.blocked_at IS NULL THEN u.avatar_path END,'blocked',u.blocked_at IS NOT NULL,
  'total',(SELECT count(*) FROM public.reviews r WHERE r.user_id=u.id AND r.moderation_state='visible' AND r.deleted_by_author_at IS NULL),
  'reviews',coalesce((SELECT jsonb_agg(item ORDER BY published DESC,rid DESC) FROM (
   SELECT jsonb_build_object('id',r.id,'gameId',g.id,'gameTitle',g.title,'body',r.body,'overallScore',r.overall_score) AS item, r.created_at AS published,r.id AS rid
   FROM public.reviews r JOIN public.games g ON g.id=r.game_id
   WHERE r.user_id=u.id AND r.moderation_state='visible' AND r.deleted_by_author_at IS NULL
   ORDER BY r.created_at DESC,r.id DESC LIMIT 10 OFFSET greatest(0,(p_page::bigint-1)*10)
  ) page_rows),'[]'::jsonb))
 FROM public.users u WHERE u.id=p_id AND u.deleted_at IS NULL
$$;
CREATE OR REPLACE FUNCTION playmarks_private.own_profile(p_auth uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('id',u.id,'nickname',u.nickname,'avatarPath',u.avatar_path,'blocked',u.blocked_at IS NOT NULL,'blockReason',u.block_reason,'role',u.role)
 FROM public.users u WHERE u.auth_user_id=p_auth AND u.deleted_at IS NULL
$$;
CREATE OR REPLACE FUNCTION playmarks_private.update_profile(p_auth uuid,p_nick text,p_changed boolean,p_avatar text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u public.users;
BEGIN
 SELECT * INTO u FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PF404',MESSAGE='profile_not_found'; END IF;
 IF u.blocked_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='PF403',MESSAGE='account_blocked'; END IF;
 UPDATE public.users SET nickname=coalesce(p_nick,nickname), avatar_path=CASE WHEN p_changed THEN p_avatar ELSE avatar_path END WHERE id=u.id;
 RETURN jsonb_build_object('previousAvatar',CASE WHEN p_changed THEN u.avatar_path END);
END $$;
CREATE OR REPLACE FUNCTION playmarks_private.delete_account(p_auth uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u public.users; op uuid:=gen_random_uuid(); at_time timestamptz:=clock_timestamp();
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_auth::text,5193));
 SELECT * INTO u FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN
  IF EXISTS(SELECT FROM playmarks_private.deleted_auth WHERE digest=md5(p_auth::text)) THEN RETURN '{}'::jsonb; END IF;
  RAISE EXCEPTION USING ERRCODE='PF404',MESSAGE='profile_not_found';
 END IF;
 INSERT INTO playmarks_private.deleted_auth VALUES (md5(p_auth::text)) ON CONFLICT DO NOTHING;
 UPDATE public.reviews SET body=NULL,overall_score=NULL,story_score=NULL,gameplay_score=NULL,graphics_score=NULL,
  technical_score=NULL,atmosphere_score=NULL,submitted_for_review_at=NULL,
  deleted_by_author_at=at_time,updated_at=at_time WHERE user_id=u.id AND deleted_by_author_at IS NULL;
 UPDATE public.reports SET explanation=NULL WHERE reporter_id=u.id;
 WITH changed AS(UPDATE public.game_proposals SET status='withdrawn',closed_at=at_time
  WHERE proposed_by=u.id AND status='pending' RETURNING id)
 INSERT INTO public.moderation_log(action,operation_id,target_game_proposal_id,new_state)
 SELECT 'proposal_closed_author_deleted',op,id,'{"status":"withdrawn"}'::jsonb FROM changed;
 WITH changed AS (UPDATE public.ban_proposals SET
  status=CASE WHEN target_user_id=u.id THEN 'target_deleted' ELSE 'withdrawn' END,closed_at=at_time,reason=NULL,decision_reason=NULL
  WHERE status='pending' AND (target_user_id=u.id OR proposed_by=u.id) RETURNING id,status)
 INSERT INTO public.moderation_log(action,operation_id,target_ban_proposal_id,new_state)
 SELECT CASE WHEN status='target_deleted' THEN 'proposal_closed_target_deleted' ELSE 'proposal_closed_author_deleted' END,
  op,id,jsonb_build_object('status',status) FROM changed;
 UPDATE public.ban_proposals SET reason=NULL,decision_reason=NULL WHERE target_user_id=u.id OR proposed_by=u.id;
 UPDATE public.moderation_log l SET reason=NULL WHERE l.actor_user_id=u.id OR l.target_user_id=u.id
  OR l.target_review_id IN (SELECT id FROM public.reviews WHERE user_id=u.id)
  OR l.target_ban_proposal_id IN (SELECT id FROM public.ban_proposals WHERE target_user_id=u.id OR proposed_by=u.id)
  OR l.source_ban_proposal_id IN (SELECT id FROM public.ban_proposals WHERE target_user_id=u.id OR proposed_by=u.id)
  OR l.target_report_id IN (SELECT id FROM public.reports WHERE reporter_id=u.id OR reported_user_id=u.id)
  OR l.source_report_id IN (SELECT id FROM public.reports WHERE reporter_id=u.id OR reported_user_id=u.id);
 UPDATE public.users SET nickname=NULL,avatar_path=NULL,role='user',blocked_at=NULL,block_reason=NULL,
  auth_user_id=NULL,deleted_at=at_time WHERE id=u.id;
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_user_id,new_state)
 VALUES(u.id,'account_deleted',op,u.id,'{"deleted":true}'::jsonb);
 RETURN jsonb_build_object('previousAvatar',u.avatar_path);
END $$;
REVOKE ALL ON FUNCTION playmarks_private.public_profile(uuid,int),playmarks_private.own_profile(uuid),
 playmarks_private.update_profile(uuid,text,boolean,text),playmarks_private.delete_account(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION playmarks_private.public_profile(uuid,int),playmarks_private.own_profile(uuid),
 playmarks_private.update_profile(uuid,text,boolean,text),playmarks_private.delete_account(uuid) TO playmarks_write;
COMMIT;
