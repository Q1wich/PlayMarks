-- Republication reuses the owner's original review row. No privilege changes.
BEGIN;
CREATE OR REPLACE FUNCTION review_private.publish_review(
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
    ON CONFLICT ON CONSTRAINT reviews_author_game_uq DO UPDATE SET
        body=EXCLUDED.body, overall_score=EXCLUDED.overall_score, story_score=EXCLUDED.story_score,
        gameplay_score=EXCLUDED.gameplay_score, graphics_score=EXCLUDED.graphics_score,
        technical_score=EXCLUDED.technical_score, atmosphere_score=EXCLUDED.atmosphere_score,
        deleted_by_author_at=NULL, submitted_for_review_at=NULL, updated_at=clock_timestamp(),
        -- Deletion cancels a submitted draft. Rewriting it does not submit the new text.
        moderation_state=CASE WHEN reviews.moderation_state='pending_review' THEN 'hidden' ELSE reviews.moderation_state END
    WHERE reviews.deleted_by_author_at IS NOT NULL
    RETURNING reviews.id INTO v_review;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV005', MESSAGE='review_exists'; END IF;
    RETURN v_review;
END;
$publish$;
COMMIT;
