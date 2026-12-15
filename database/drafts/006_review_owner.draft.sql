-- Owner actions only. No restoring, republishing, or changing moderation state.
BEGIN;
CREATE FUNCTION review_private.get_own_review(p_auth uuid,p_game uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE v_user uuid; v_blocked boolean; v_archived boolean; v_result jsonb;
BEGIN
 SELECT id,blocked_at IS NOT NULL INTO v_user,v_blocked FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV001',MESSAGE='profile_required'; END IF;
 SELECT archived_at IS NOT NULL INTO v_archived FROM public.games WHERE id=p_game;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV003',MESSAGE='game_not_found'; END IF;
 SELECT jsonb_build_object('id',r.id,'body',r.body,'overallScore',r.overall_score,'scores',
    jsonb_build_object('story',r.story_score,'gameplay',r.gameplay_score,'graphics',r.graphics_score,
        'technical',r.technical_score,'atmosphere',r.atmosphere_score),
    'moderationState',r.moderation_state,'deleted',r.deleted_by_author_at IS NOT NULL,
    'canEdit',NOT v_blocked AND NOT v_archived AND r.deleted_by_author_at IS NULL AND r.moderation_state <> 'pending_review',
    'canDelete',r.deleted_by_author_at IS NULL)
 INTO v_result FROM public.reviews r WHERE r.user_id=v_user AND r.game_id=p_game;
 RETURN v_result;
END;
$fn$;
CREATE FUNCTION review_private.edit_own_review(
 p_auth uuid,p_game uuid,p_body text,p_overall smallint,p_story smallint,
 p_gameplay smallint,p_graphics smallint,p_technical smallint,p_atmosphere smallint
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE v_user uuid; v_blocked boolean; v_archived boolean; v_id uuid; v_state text;
BEGIN
 SELECT id,blocked_at IS NOT NULL INTO v_user,v_blocked FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV001',MESSAGE='profile_required'; END IF;
 IF v_blocked THEN RAISE EXCEPTION USING ERRCODE='RV002',MESSAGE='account_blocked'; END IF;
 SELECT archived_at IS NOT NULL INTO v_archived FROM public.games WHERE id=p_game FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV003',MESSAGE='game_not_found'; END IF;
 IF v_archived THEN RAISE EXCEPTION USING ERRCODE='RV004',MESSAGE='game_archived'; END IF;
 SELECT r.id,r.moderation_state INTO v_id,v_state FROM public.reviews r
 WHERE r.user_id=v_user AND r.game_id=p_game AND r.deleted_by_author_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV006',MESSAGE='own_review_not_found'; END IF;
 IF v_state='pending_review' THEN RAISE EXCEPTION USING ERRCODE='RV007',MESSAGE='review_pending'; END IF;
 UPDATE public.reviews SET body=p_body,overall_score=p_overall,story_score=p_story,gameplay_score=p_gameplay,
  graphics_score=p_graphics,technical_score=p_technical,atmosphere_score=p_atmosphere,updated_at=clock_timestamp()
 WHERE id=v_id;
 RETURN v_id;
END;
$fn$;
CREATE FUNCTION review_private.delete_own_review(p_auth uuid,p_game uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE v_user uuid;
BEGIN
 SELECT id INTO v_user FROM public.users WHERE auth_user_id=p_auth AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='RV001',MESSAGE='profile_required'; END IF;
 UPDATE public.reviews SET body=NULL,overall_score=NULL,story_score=NULL,gameplay_score=NULL,
  graphics_score=NULL,technical_score=NULL,atmosphere_score=NULL,submitted_for_review_at=NULL,
  deleted_by_author_at=clock_timestamp(),updated_at=clock_timestamp()
 WHERE user_id=v_user AND game_id=p_game AND deleted_by_author_at IS NULL;
 IF NOT FOUND AND NOT EXISTS(SELECT 1 FROM public.reviews WHERE user_id=v_user AND game_id=p_game)
 THEN RAISE EXCEPTION USING ERRCODE='RV006',MESSAGE='own_review_not_found'; END IF;
END;
$fn$;
REVOKE ALL ON FUNCTION review_private.get_own_review(uuid,uuid),review_private.edit_own_review(uuid,uuid,text,smallint,smallint,smallint,smallint,smallint,smallint),review_private.delete_own_review(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION review_private.get_own_review(uuid,uuid),review_private.edit_own_review(uuid,uuid,text,smallint,smallint,smallint,smallint,smallint,smallint),review_private.delete_own_review(uuid,uuid) TO review_write;
COMMIT;
