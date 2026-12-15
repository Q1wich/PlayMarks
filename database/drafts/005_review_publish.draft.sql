-- First publication only. No update, delete, repost or moderation rights.
BEGIN;
CREATE ROLE review_write NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA review_private;
REVOKE ALL ON SCHEMA review_private FROM PUBLIC;
GRANT USAGE ON SCHEMA review_private TO review_write;

-- This is reached only with the server role, after server-side Supabase Auth verification.
-- The function acquires locks so a block/archive transition cannot interleave with publication.
CREATE FUNCTION review_private.publish_review(
    p_auth_id uuid, p_game_id uuid, p_body text, p_overall smallint,
    p_story smallint, p_gameplay smallint, p_graphics smallint, p_technical smallint, p_atmosphere smallint
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $publish$
DECLARE v_user uuid; v_blocked timestamptz; v_archived timestamptz; v_review uuid;
BEGIN
    SELECT u.id, u.blocked_at INTO v_user,v_blocked FROM public.users u
    WHERE u.auth_user_id=p_auth_id AND u.deleted_at IS NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV001', MESSAGE='profile_required'; END IF;
    IF v_blocked IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='RV002', MESSAGE='account_blocked'; END IF;

    SELECT g.archived_at INTO v_archived FROM public.games g WHERE g.id=p_game_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV003', MESSAGE='game_not_found'; END IF;
    IF v_archived IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='RV004', MESSAGE='game_archived'; END IF;

    INSERT INTO public.reviews (user_id,game_id,body,overall_score,story_score,gameplay_score,graphics_score,technical_score,atmosphere_score)
    VALUES (v_user,p_game_id,p_body,p_overall,p_story,p_gameplay,p_graphics,p_technical,p_atmosphere)
    ON CONFLICT ON CONSTRAINT reviews_author_game_uq DO NOTHING RETURNING id INTO v_review;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV005', MESSAGE='review_exists'; END IF;
    RETURN v_review;
END;
$publish$;
REVOKE ALL ON FUNCTION review_private.publish_review(uuid,uuid,text,smallint,smallint,smallint,smallint,smallint,smallint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION review_private.publish_review(uuid,uuid,text,smallint,smallint,smallint,smallint,smallint,smallint) TO review_write;

DO $guard$
BEGIN
 IF has_schema_privilege('review_write','public','CREATE') OR EXISTS (
   SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname IN ('public','auth') AND c.relkind IN ('r','p')
   AND (has_any_column_privilege('review_write',c.oid,'SELECT, INSERT, UPDATE, REFERENCES')
        OR has_table_privilege('review_write',c.oid,'DELETE, TRUNCATE, TRIGGER'))
 ) THEN RAISE EXCEPTION 'review_write has unexpected table privileges'; END IF;
END;
$guard$;
COMMIT;
