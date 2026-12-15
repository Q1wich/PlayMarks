BEGIN;
CREATE OR REPLACE FUNCTION playmarks_private.user_admin(a uuid, act text, id_arg uuid, why text, hide boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE
 actor public.users%ROWTYPE; target public.users%ROWTYPE; proposal public.ban_proposals%ROWTYPE;
 op uuid:=gen_random_uuid(); subject uuid:=id_arg; restored integer:=0; event text; old jsonb; new jsonb;
BEGIN
 SELECT u.* INTO actor FROM public.users u WHERE u.auth_user_id=a AND u.deleted_at IS NULL AND u.blocked_at IS NULL FOR SHARE;
 IF NOT FOUND OR actor.role NOT IN ('moderator','admin') THEN RAISE EXCEPTION USING ERRCODE='UA403', MESSAGE='forbidden'; END IF;
 IF act='list' THEN RETURN jsonb_build_object(
 'users',(SELECT coalesce(jsonb_agg(x),'[]') FROM (SELECT id,nickname,role,blocked_at IS NOT NULL AS blocked FROM public.users WHERE deleted_at IS NULL AND role<>'admin' AND id<>actor.id ORDER BY nickname,id LIMIT 300)x),
 'proposals',(SELECT coalesce(jsonb_agg(x),'[]') FROM (SELECT p.id,p.reason,p.proposed_by=actor.id AS own,u.nickname FROM public.ban_proposals p JOIN public.users u ON u.id=p.target_user_id WHERE p.status='pending' AND (actor.role='admin' OR p.proposed_by=actor.id) ORDER BY p.created_at DESC LIMIT 100)x),
 'batches',(SELECT coalesce(jsonb_agg(x),'[]') FROM (SELECT l.operation_id AS id,u.nickname FROM public.moderation_log l JOIN public.users u ON u.id=l.target_user_id WHERE actor.role='admin' AND l.action='user_blocked' AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND EXISTS(SELECT FROM public.moderation_log h WHERE h.operation_id=l.operation_id AND h.action='review_hidden_in_batch' AND NOT EXISTS(SELECT FROM public.moderation_log r WHERE r.target_review_id=h.target_review_id AND r.id>h.id)) ORDER BY l.id DESC LIMIT 100)x),
 'admin',actor.role='admin'); END IF;
 IF act NOT IN ('propose','withdraw','approve','reject','block','unblock','restore','grant','revoke') OR id_arg IS NULL THEN RAISE EXCEPTION USING ERRCODE='UA400',MESSAGE='invalid_action'; END IF;
 IF act NOT IN ('propose','withdraw') AND actor.role<>'admin' THEN RAISE EXCEPTION USING ERRCODE='UA403',MESSAGE='forbidden'; END IF;
 IF act IN ('withdraw','approve','reject') THEN
   SELECT p.target_user_id INTO subject FROM public.ban_proposals p WHERE p.id=id_arg;
 ELSIF act='restore' THEN
   SELECT l.target_user_id INTO subject FROM public.moderation_log l WHERE l.operation_id=id_arg AND l.action='user_blocked';
 END IF;
 SELECT u.* INTO target FROM public.users u WHERE u.id=subject AND u.deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='UA404',MESSAGE='target_not_found'; END IF;
 IF target.role='admin' OR target.id=actor.id THEN RAISE EXCEPTION USING ERRCODE='UA403',MESSAGE='forbidden'; END IF;
 IF act IN ('withdraw','approve','reject') THEN
   SELECT p.* INTO proposal FROM public.ban_proposals p WHERE p.id=id_arg AND p.status='pending' FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='proposal_closed'; END IF;
   IF act='withdraw' AND proposal.proposed_by<>actor.id THEN RAISE EXCEPTION USING ERRCODE='UA403',MESSAGE='forbidden'; END IF;
 END IF;
 why:=nullif(btrim(why),'');
 IF char_length(why)>1000 OR (act IN ('block','propose') AND why IS NULL) THEN RAISE EXCEPTION USING ERRCODE='UA400',MESSAGE='invalid_reason'; END IF;
 IF act='propose' THEN
  IF target.role<>'user' OR target.blocked_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='target_not_eligible'; END IF;
  INSERT INTO public.ban_proposals(proposed_by,target_user_id,reason) VALUES(actor.id,target.id,why)
  RETURNING id INTO id_arg;
  RETURN jsonb_build_object('id',id_arg);
 END IF;
 IF act IN ('approve','block') THEN
  IF target.role<>'user' OR target.blocked_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='target_not_eligible'; END IF;
  why:=coalesce(why,proposal.reason);
  UPDATE public.users SET blocked_at=clock_timestamp(),block_reason=why WHERE id=target.id;
  IF hide IS TRUE THEN
   WITH changed AS (
    UPDATE public.reviews SET moderation_state='hidden',updated_at=clock_timestamp()
    WHERE user_id=target.id AND deleted_by_author_at IS NULL AND moderation_state='visible'
    RETURNING id,updated_at
   )
   INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_review_id,source_ban_proposal_id,previous_state,new_state)
   SELECT actor.id,'review_hidden_in_batch',op,c.id,proposal.id,'{"moderation_state":"visible"}',
   jsonb_build_object('moderation_state','hidden','updated_at',c.updated_at) FROM changed c;
  END IF;
  -- A direct block also resolves any outstanding proposal for this target.
  IF act='block' THEN
   SELECT p.* INTO proposal FROM public.ban_proposals p WHERE p.target_user_id=target.id AND p.status='pending' FOR UPDATE;
   IF FOUND THEN act:='approve'; id_arg:=proposal.id; END IF;
  END IF;
  event:='user_blocked'; old:='{"blocked":false}'; new:='{"blocked":true}';
 ELSIF act='unblock' THEN
  IF target.blocked_at IS NULL THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='not_blocked'; END IF;
  UPDATE public.users SET blocked_at=NULL,block_reason=NULL WHERE id=target.id;
  event:='user_unblocked'; old:='{"blocked":true}'; new:='{"blocked":false}';
 ELSIF act IN ('grant','revoke') THEN
  IF target.blocked_at IS NOT NULL OR target.role<>(CASE WHEN act='grant' THEN 'user' ELSE 'moderator' END)
     OR (act='grant' AND EXISTS(SELECT FROM public.ban_proposals p WHERE p.target_user_id=target.id AND p.status='pending'))
  THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='target_not_eligible'; END IF;
  UPDATE public.users SET role=CASE WHEN act='grant' THEN 'moderator' ELSE 'user' END WHERE id=target.id;
  event:=CASE WHEN act='grant' THEN 'moderator_granted' ELSE 'moderator_revoked' END;
  old:=jsonb_build_object('role',target.role); new:=jsonb_build_object('role',CASE WHEN act='grant' THEN 'moderator' ELSE 'user' END);
 ELSIF act='restore' THEN
  IF target.blocked_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='UA409',MESSAGE='still_blocked'; END IF;
  PERFORM r.id FROM public.reviews r JOIN public.moderation_log h ON h.target_review_id=r.id
  WHERE r.user_id=target.id AND h.operation_id=id_arg AND h.action='review_hidden_in_batch' ORDER BY r.id FOR UPDATE OF r;
  WITH changed AS (
   UPDATE public.reviews r SET moderation_state='visible',updated_at=clock_timestamp()
   FROM public.moderation_log h WHERE h.target_review_id=r.id AND h.operation_id=id_arg
   AND h.action='review_hidden_in_batch' AND r.user_id=target.id AND r.deleted_by_author_at IS NULL
   AND r.moderation_state='hidden' AND r.updated_at=(h.new_state->>'updated_at')::timestamptz
   AND NOT EXISTS(SELECT FROM public.moderation_log later WHERE later.target_review_id=r.id AND later.id>h.id)
   RETURNING r.id
  )
  INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_review_id,previous_state,new_state)
  SELECT actor.id,'review_restored_from_batch',op,id,'{"moderation_state":"hidden"}',
   jsonb_build_object('moderation_state','visible','source_operation_id',id_arg) FROM changed;
  GET DIAGNOSTICS restored=ROW_COUNT;
 END IF;
 IF event IS NOT NULL THEN
  INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_user_id,source_ban_proposal_id,previous_state,new_state,reason)
  VALUES(actor.id,event,op,target.id,proposal.id,old,new,why);
 END IF;
 IF act IN ('approve','reject','withdraw') THEN
  UPDATE public.ban_proposals SET status=CASE act WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected' ELSE 'withdrawn' END,
   closed_at=clock_timestamp(),decided_by=CASE WHEN act<>'withdraw' THEN actor.id END,
   decision_reason=CASE WHEN act<>'withdraw' THEN why END WHERE id=id_arg RETURNING * INTO proposal;
  INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_ban_proposal_id,previous_state,new_state,reason)
  VALUES(actor.id,CASE act WHEN 'approve' THEN 'ban_proposal_approved' WHEN 'reject' THEN 'ban_proposal_rejected' ELSE 'proposal_withdrawn' END,
    op,id_arg,'{"status":"pending"}',jsonb_build_object('status',proposal.status),why);
 END IF;
 RETURN jsonb_build_object('operationId',op,'restored',restored);
END
$fn$;
REVOKE ALL ON FUNCTION playmarks_private.user_admin(uuid,text,uuid,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION playmarks_private.user_admin(uuid,text,uuid,text,boolean) TO playmarks_write;
COMMIT;