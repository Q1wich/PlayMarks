BEGIN;
CREATE FUNCTION playmarks_private.report_action(p_auth uuid,p_action text,p_id uuid,p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE u public.users; v public.reviews; g public.games; r public.reports; target public.users;
 t uuid; op uuid:=gen_random_uuid(); action text; new_state text; rationale text:=nullif(btrim(p_data->>'reason'),'');
 part text:=p_data->>'profilePart'; cat text:=p_data->>'category'; exp text:=nullif(btrim(p_data->>'explanation'),'');
 decision text:=p_data->>'resolution'; kind text:=p_data->>'targetType'; result jsonb; source uuid;
BEGIN
 IF p_action IN ('submit','withdraw','hide','approve','reject','create','reset_nickname','reset_avatar','resolve') THEN
   SELECT * INTO u FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL FOR SHARE;
 ELSE SELECT * INTO u FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL;
 END IF;
 IF u.id IS NULL OR u.blocked_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='RM403',MESSAGE='permission_denied'; END IF;
 IF p_action NOT IN ('submit','withdraw','create') AND u.role NOT IN ('moderator','admin') THEN
  RAISE EXCEPTION USING ERRCODE='RM403',MESSAGE='permission_denied';
 END IF;
 IF char_length(rationale)>1000 THEN RAISE EXCEPTION USING ERRCODE='RM400',MESSAGE='invalid_reason'; END IF;
 IF p_action='queue' THEN
   RETURN jsonb_build_object('reports',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM (
      SELECT rep.id,rep.category,rep.explanation,rep.profile_part,rep.created_at,
       rv.id AS review_id,rv.body,rv.moderation_state,pu.id AS profile_id,pu.nickname,pu.avatar_path
      FROM public.reports rep LEFT JOIN public.reviews rv ON rv.id=rep.review_id
      LEFT JOIN public.users pu ON pu.id=rep.reported_user_id
      WHERE rep.status='pending' ORDER BY rep.created_at,rep.id LIMIT 100) i),'[]'::jsonb),
   'submissions',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM (
      SELECT rv.id,rv.body,rv.overall_score,rv.submitted_for_review_at,
       p.nickname,p.blocked_at IS NOT NULL AS blocked,gm.id AS game_id,gm.title,
       gm.archived_at IS NOT NULL AS archived,rv.user_id=u.id AS own
      FROM public.reviews rv JOIN public.games gm ON gm.id=rv.game_id JOIN public.users p ON p.id=rv.user_id
      WHERE rv.moderation_state='pending_review' AND rv.deleted_by_author_at IS NULL AND p.deleted_at IS NULL
      ORDER BY rv.submitted_for_review_at,rv.id LIMIT 100) i),'[]'::jsonb));
 ELSIF p_action='create' THEN
  IF cat IS NULL OR cat NOT IN ('harassment','spam','inappropriate','other') OR char_length(exp)>1000 OR (cat='other' AND exp IS NULL)
  THEN RAISE EXCEPTION USING ERRCODE='RM400',MESSAGE='invalid_report'; END IF;
  IF kind='review' AND part IS NULL THEN
   SELECT rv.user_id INTO t FROM public.reviews rv JOIN public.users a ON a.id=rv.user_id
    WHERE rv.id=p_id AND rv.deleted_by_author_at IS NULL AND rv.moderation_state='visible' AND a.deleted_at IS NULL;
  ELSIF kind='profile' AND part IN ('nickname','avatar') THEN
   SELECT id INTO t FROM public.users WHERE id=p_id AND deleted_at IS NULL AND blocked_at IS NULL
     AND (part='nickname' OR avatar_path IS NOT NULL);
  ELSE RAISE EXCEPTION USING ERRCODE='RM400',MESSAGE='invalid_report'; END IF;
  IF t IS NULL THEN RAISE EXCEPTION USING ERRCODE='RM404',MESSAGE='target_missing'; END IF;
  IF t=u.id THEN RAISE EXCEPTION USING ERRCODE='RM403',MESSAGE='self_action'; END IF;
  INSERT INTO public.reports(reporter_id,review_id,reported_user_id,profile_part,category,explanation)
  VALUES(u.id,CASE WHEN kind='review' THEN p_id END,CASE WHEN kind='profile' THEN p_id END,part,cat,exp)
  ON CONFLICT DO NOTHING RETURNING id INTO t;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='duplicate_report'; END IF;
  RETURN jsonb_build_object('id',t);
 ELSIF p_action='resolve' THEN
  SELECT * INTO r FROM public.reports WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RM404',MESSAGE='target_missing'; END IF;
  IF r.status<>'pending' THEN RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='state_changed'; END IF;
  IF decision IS NULL OR decision NOT IN ('action_taken','no_violation','content_removed') THEN
    RAISE EXCEPTION USING ERRCODE='RM400',MESSAGE='invalid_resolution'; END IF;
  IF decision='action_taken' AND NOT EXISTS(SELECT 1 FROM public.moderation_log ml WHERE ml.source_report_id=r.id AND ml.action IN ('review_hidden','nickname_reset','avatar_reset')) THEN
    RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='action_required'; END IF;
  UPDATE public.reports SET status='resolved',resolved_by=u.id,resolved_at=clock_timestamp(),resolution=decision WHERE id=r.id;
  INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_report_id,previous_state,new_state,reason)
  VALUES(u.id,'report_resolved',op,r.id,'{"status":"pending"}',jsonb_build_object('status','resolved','resolution',decision),rationale);
  RETURN jsonb_build_object('state','resolved');
 END IF;

 source:=(p_data->>'reportId')::uuid;
 IF source IS NOT NULL THEN
  SELECT * INTO r FROM public.reports WHERE id=source AND status='pending' FOR UPDATE;
  IF NOT FOUND OR NOT ((p_action='hide' AND r.review_id IS NOT DISTINCT FROM p_id)
   OR (p_action='reset_nickname' AND r.reported_user_id IS NOT DISTINCT FROM p_id AND r.profile_part='nickname')
   OR (p_action='reset_avatar' AND r.reported_user_id IS NOT DISTINCT FROM p_id AND r.profile_part='avatar')) THEN
   RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='state_changed';
  END IF;
 END IF;
 IF p_action IN ('reset_nickname','reset_avatar') THEN
   SELECT * INTO target FROM public.users WHERE id=p_id AND deleted_at IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RM404',MESSAGE='target_missing'; END IF;
   IF target.id=u.id OR (u.role='moderator' AND target.role<>'user') THEN
      RAISE EXCEPTION USING ERRCODE='RM403',MESSAGE='permission_denied'; END IF;
   IF p_action='reset_nickname' THEN
     UPDATE public.users SET nickname='Гравець-'||left(replace(gen_random_uuid()::text,'-',''),16) WHERE id=target.id;
     action:='nickname_reset';
   ELSE UPDATE public.users SET avatar_path=NULL WHERE id=target.id; action:='avatar_reset'; END IF;
   INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_user_id,source_report_id,previous_state,new_state,reason)
   VALUES(u.id,action,op,target.id,source,'{"reset":false}','{"reset":true}',rationale);
   RETURN jsonb_build_object('state','reset','assetToRemove',CASE WHEN p_action='reset_avatar' THEN target.avatar_path END);
 END IF;

 SELECT * INTO g FROM public.games WHERE id=(SELECT game_id FROM public.reviews WHERE id=p_id) FOR SHARE;
 SELECT * INTO v FROM public.reviews WHERE id=p_id AND deleted_by_author_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RM404',MESSAGE='target_missing'; END IF;
 IF (p_action IN ('submit','withdraw') AND v.user_id<>u.id)
 OR (p_action IN ('approve','reject','hide') AND v.user_id=u.id) THEN
  RAISE EXCEPTION USING ERRCODE='RM403',MESSAGE='self_action';
 END IF;
 IF (p_action='submit' AND v.moderation_state<>'hidden')
 OR (p_action IN ('withdraw','approve','reject') AND v.moderation_state<>'pending_review')
 OR (p_action='hide' AND v.moderation_state<>'visible') THEN
  RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='state_changed'; END IF;
 IF g.archived_at IS NOT NULL AND p_action IN ('submit','approve','reject') THEN
  RAISE EXCEPTION USING ERRCODE='RM409',MESSAGE='game_archived';
 END IF;
 CASE p_action
 WHEN 'submit' THEN action:='review_submitted'; new_state:='pending_review';
 WHEN 'withdraw' THEN action:='review_submission_withdrawn'; new_state:='hidden';
 WHEN 'approve' THEN action:='review_recheck_approved'; new_state:='visible';
 WHEN 'reject' THEN action:='review_recheck_rejected'; new_state:='hidden';
 WHEN 'hide' THEN action:='review_hidden'; new_state:='hidden';
 ELSE RAISE EXCEPTION USING ERRCODE='RM400',MESSAGE='invalid_action';
 END CASE;
 UPDATE public.reviews SET moderation_state=new_state,submitted_for_review_at=CASE WHEN new_state='pending_review' THEN clock_timestamp() END,
  updated_at=clock_timestamp() WHERE id=v.id;
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_review_id,source_report_id,previous_state,new_state,reason)
 VALUES(u.id,action,op,v.id,source,jsonb_build_object('moderation_state',v.moderation_state),jsonb_build_object('moderation_state',new_state),rationale);
 RETURN jsonb_build_object('state',new_state);
END;
$fn$;
REVOKE ALL ON FUNCTION playmarks_private.report_action(uuid,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION playmarks_private.report_action(uuid,text,uuid,jsonb) TO playmarks_write;
COMMIT;
