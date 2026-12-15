-- Staff-only read model; never exposes audit history through public Data API.
BEGIN;
CREATE OR REPLACE FUNCTION playmarks_private.audit_page(p_auth uuid,p_before bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.auth_user_id=p_auth
  AND u.deleted_at IS NULL AND u.blocked_at IS NULL AND u.role IN ('moderator','admin'))
 THEN RAISE EXCEPTION USING ERRCODE='AU403',MESSAGE='staff_only'; END IF;
 RETURN COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id::bigint DESC)
 FROM (SELECT l.id::text id,l.action,l.created_at,l.operation_id,l.reason,
              COALESCE(u.nickname,CASE WHEN l.actor_user_id IS NULL THEN 'Система' ELSE 'Видалений акаунт' END) AS actor,
              COALESCE(l.target_user_id,l.target_review_id,l.target_game_id,l.target_report_id,l.target_game_proposal_id,l.target_ban_proposal_id) AS target
       FROM public.moderation_log l LEFT JOIN public.users u ON u.id=l.actor_user_id
       WHERE p_before IS NULL OR l.id<p_before ORDER BY l.id DESC LIMIT 31) x), '[]'::jsonb);
END;
$fn$;
REVOKE ALL ON FUNCTION playmarks_private.audit_page(uuid,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION playmarks_private.audit_page(uuid,bigint) TO playmarks_write;
COMMIT;
