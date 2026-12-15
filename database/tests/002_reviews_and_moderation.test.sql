-- Runs after 001_profiles_and_catalog.test.sql in the same in-memory database.
INSERT INTO auth.users (id) VALUES
  ('11000000-0000-0000-0000-000000000001'),('11000000-0000-0000-0000-000000000002'),
  ('11000000-0000-0000-0000-000000000003'),('11000000-0000-0000-0000-000000000004');
INSERT INTO public.users (id,auth_user_id,nickname,role) VALUES
  ('21000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000001','AuthorA','user'),
  ('21000000-0000-0000-0000-000000000002','11000000-0000-0000-0000-000000000002','AuthorB','user'),
  ('21000000-0000-0000-0000-000000000003','11000000-0000-0000-0000-000000000003','ModA','moderator'),
  ('21000000-0000-0000-0000-000000000004','11000000-0000-0000-0000-000000000004','AdminA','admin');

INSERT INTO public.reviews(id,user_id,game_id,body,overall_score)
VALUES ('22000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Valid review',0);
DO $case$ BEGIN
    IF NOT (EXISTS (SELECT FROM public.reviews WHERE id='22000000-0000-0000-0000-000000000001' AND overall_score=0 AND story_score IS NULL)) THEN RAISE EXCEPTION 'FAIL zero score counts as supplied and criteria may be omitted'; END IF;
    RAISE NOTICE 'PASS zero score counts as supplied and criteria may be omitted';
END $case$;
SELECT pg_temp.expect_fail('single review per author and game', $stmt$INSERT INTO public.reviews(user_id,game_id,body,overall_score) VALUES ('21000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Duplicate',85)$stmt$, '23505', 'reviews_author_game_uq');
SELECT pg_temp.expect_fail('content cannot be whitespace', $stmt$UPDATE public.reviews SET body=E' \t' WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_content_ck');
SELECT pg_temp.expect_fail('content maximum length', $stmt$UPDATE public.reviews SET body=repeat('x',5001) WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_content_ck');
SELECT pg_temp.expect_fail('overall score is required', $stmt$UPDATE public.reviews SET overall_score=NULL WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_content_ck');
SELECT pg_temp.expect_fail('overall score cannot exceed 100', $stmt$UPDATE public.reviews SET overall_score=101 WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_scores_ck');
SELECT pg_temp.expect_fail('optional score cannot be negative', $stmt$UPDATE public.reviews SET technical_score=-1 WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_scores_ck');
SELECT pg_temp.expect_fail('deleted review cannot retain content', $stmt$UPDATE public.reviews SET deleted_by_author_at=now() WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_content_ck');
SELECT pg_temp.expect_fail('pending review requires timestamp', $stmt$UPDATE public.reviews SET moderation_state='pending_review' WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_submission_ck');
SELECT pg_temp.expect_fail('visible review cannot have submission timestamp', $stmt$UPDATE public.reviews SET submitted_for_review_at=now() WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_submission_ck');
UPDATE public.reviews SET moderation_state='pending_review', submitted_for_review_at=now(), story_score=80 WHERE id='22000000-0000-0000-0000-000000000001';
UPDATE public.reviews SET body=NULL, overall_score=NULL, story_score=NULL, submitted_for_review_at=NULL, deleted_by_author_at=now() WHERE id='22000000-0000-0000-0000-000000000001';
DO $case$ BEGIN
    IF NOT (EXISTS (SELECT FROM public.reviews WHERE id='22000000-0000-0000-0000-000000000001' AND moderation_state='pending_review' AND deleted_by_author_at IS NOT NULL AND submitted_for_review_at IS NULL)) THEN RAISE EXCEPTION 'FAIL deleted review may keep its moderation state without remaining in queue'; END IF;
    RAISE NOTICE 'PASS deleted review may keep its moderation state without remaining in queue';
END $case$;
SELECT pg_temp.expect_fail('deleted review cannot keep review submission', $stmt$UPDATE public.reviews SET submitted_for_review_at=now() WHERE id='22000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reviews_submission_ck');
UPDATE public.reviews SET moderation_state='hidden', deleted_by_author_at=NULL, body='Revised', overall_score=74 WHERE id='22000000-0000-0000-0000-000000000001';
INSERT INTO public.reviews(id,user_id,game_id,body,overall_score) VALUES ('22000000-0000-0000-0000-000000000002','21000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','Another review',100);
DO $case$ BEGIN
    IF NOT ((SELECT count(*) FROM public.reviews WHERE user_id='21000000-0000-0000-0000-000000000001' AND game_id='30000000-0000-0000-0000-000000000001' AND id='22000000-0000-0000-0000-000000000001' AND moderation_state='hidden')=1) THEN RAISE EXCEPTION 'FAIL corrected hidden review can reuse the same row'; END IF;
    RAISE NOTICE 'PASS corrected hidden review can reuse the same row';
END $case$;
SELECT pg_temp.expect_fail('report requires a target', $stmt$INSERT INTO public.reports(reporter_id,category,explanation) VALUES ('21000000-0000-0000-0000-000000000002','spam',NULL)$stmt$, '23514', 'reports_target_ck');
SELECT pg_temp.expect_fail('report cannot have two targets', $stmt$INSERT INTO public.reports(reporter_id,category,review_id,reported_user_id,profile_part) VALUES ('21000000-0000-0000-0000-000000000002','spam','22000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000001','nickname')$stmt$, '23514', 'reports_target_ck');
SELECT pg_temp.expect_fail('profile report requires profile part', $stmt$INSERT INTO public.reports(reporter_id,category,reported_user_id) VALUES ('21000000-0000-0000-0000-000000000002','spam','21000000-0000-0000-0000-000000000001')$stmt$, '23514', 'reports_target_ck');
SELECT pg_temp.expect_fail('review report rejects profile part', $stmt$INSERT INTO public.reports(reporter_id,category,review_id,profile_part) VALUES ('21000000-0000-0000-0000-000000000002','spam','22000000-0000-0000-0000-000000000001','avatar')$stmt$, '23514', 'reports_target_ck');
SELECT pg_temp.expect_fail('unknown report category', $stmt$INSERT INTO public.reports(reporter_id,category,review_id) VALUES ('21000000-0000-0000-0000-000000000002','unknown','22000000-0000-0000-0000-000000000001')$stmt$, '23514', 'reports_category_ck');
INSERT INTO public.reports(id,reporter_id,category,review_id) VALUES ('23000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000002','spam','22000000-0000-0000-0000-000000000001');
SELECT pg_temp.expect_fail('duplicate pending report on same review', $stmt$INSERT INTO public.reports(reporter_id,category,review_id) VALUES ('21000000-0000-0000-0000-000000000002','spam','22000000-0000-0000-0000-000000000001')$stmt$, '23505', 'reports_pending_review_uq');
SELECT pg_temp.expect_fail('pending report cannot already carry a decision', $stmt$UPDATE public.reports SET resolution='action_taken' WHERE id='23000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reports_resolution_ck');
SELECT pg_temp.expect_fail('resolved report requires actor time and outcome', $stmt$UPDATE public.reports SET status='resolved' WHERE id='23000000-0000-0000-0000-000000000001'$stmt$, '23514', 'reports_resolution_ck');
UPDATE public.reports SET status='resolved',resolved_by='21000000-0000-0000-0000-000000000003',resolved_at=now(),resolution='action_taken' WHERE id='23000000-0000-0000-0000-000000000001';
INSERT INTO public.reports(reporter_id,category,review_id) VALUES ('21000000-0000-0000-0000-000000000002','other','22000000-0000-0000-0000-000000000001');
UPDATE public.reports SET explanation='Test context' WHERE review_id='22000000-0000-0000-0000-000000000001' AND category='other';
UPDATE public.reports SET explanation=NULL WHERE review_id='22000000-0000-0000-0000-000000000001' AND category='other';
INSERT INTO public.reports(reporter_id,category,reported_user_id,profile_part)
VALUES ('21000000-0000-0000-0000-000000000002','inappropriate','21000000-0000-0000-0000-000000000001','nickname'), ('21000000-0000-0000-0000-000000000002','inappropriate','21000000-0000-0000-0000-000000000001','avatar');
DO $case$ BEGIN
    IF NOT ((SELECT count(*) FROM public.reports WHERE status='pending' AND reporter_id='21000000-0000-0000-0000-000000000002')=3) THEN RAISE EXCEPTION 'FAIL closed report allows another and either profile part can be reported'; END IF;
    RAISE NOTICE 'PASS closed report allows another and either profile part can be reported';
END $case$;
SELECT pg_temp.expect_fail('duplicate pending report on same profile part', $stmt$INSERT INTO public.reports(reporter_id,category,reported_user_id,profile_part) VALUES ('21000000-0000-0000-0000-000000000002','spam','21000000-0000-0000-0000-000000000001','avatar')$stmt$, '23505', 'reports_pending_profile_uq');
SELECT pg_temp.expect_fail('catalog proposal payload must be object', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data) VALUES ('21000000-0000-0000-0000-000000000003','add','[]')$stmt$, '23514', 'game_proposals_data_ck');
SELECT pg_temp.expect_fail('pending add proposal has no game yet', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,game_id) VALUES ('21000000-0000-0000-0000-000000000003','add','{}','30000000-0000-0000-0000-000000000001')$stmt$, '23514', 'game_proposals_game_ck');
SELECT pg_temp.expect_fail('stale cannot be used for add proposal', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,status,closed_at) VALUES ('21000000-0000-0000-0000-000000000003','add','{}','stale',now())$stmt$, '23514', 'game_proposals_game_ck');
SELECT pg_temp.expect_fail('pending proposal cannot have closure date', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,closed_at) VALUES ('21000000-0000-0000-0000-000000000003','add','{}',now())$stmt$, '23514', 'game_proposals_closed_ck');
SELECT pg_temp.expect_fail('approved add must reference created game', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,status,closed_at,decided_by) VALUES ('21000000-0000-0000-0000-000000000003','add','{}','approved',now(),'21000000-0000-0000-0000-000000000004')$stmt$, '23514', 'game_proposals_game_ck');
SELECT pg_temp.expect_fail('edit requires base revision', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,game_id) VALUES ('21000000-0000-0000-0000-000000000003','edit','{}','30000000-0000-0000-0000-000000000001')$stmt$, '23514', 'game_proposals_game_ck');
SELECT pg_temp.expect_fail('approved proposal requires decider', $stmt$INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,status,closed_at,game_id) VALUES ('21000000-0000-0000-0000-000000000003','add','{}','approved',now(),'30000000-0000-0000-0000-000000000001')$stmt$, '23514', 'game_proposals_decider_ck');
INSERT INTO public.game_proposals(id,proposed_by,kind,proposed_data,game_id,base_revision) VALUES ('24000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','edit','{}','30000000-0000-0000-0000-000000000001',1);
INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,game_id,base_revision) VALUES ('21000000-0000-0000-0000-000000000003','edit','{}','30000000-0000-0000-0000-000000000001',1);
UPDATE public.game_proposals SET status='stale',closed_at=now() WHERE id='24000000-0000-0000-0000-000000000001';
INSERT INTO public.games (id,title,release_year,description,cover_path)
VALUES ('30000000-0000-0000-0000-000000000002','Second game',2025,'Description','covers/002.webp');
INSERT INTO public.game_proposals(proposed_by,kind,proposed_data,game_id,status,closed_at,decided_by)
VALUES ('21000000-0000-0000-0000-000000000003','add','{}','30000000-0000-0000-0000-000000000002','approved',now(),'21000000-0000-0000-0000-000000000004');
DO $case$ BEGIN
    IF NOT ((SELECT count(*) FROM public.game_proposals WHERE (id='24000000-0000-0000-0000-000000000001' AND status='stale' AND decided_by IS NULL) OR (kind='add' AND status='approved' AND game_id IS NOT NULL))=2) THEN RAISE EXCEPTION 'FAIL edit can become stale and approved add links to new game'; END IF;
    RAISE NOTICE 'PASS edit can become stale and approved add links to new game';
END $case$;
SELECT pg_temp.expect_fail('ban proposal cannot target its author', $stmt$INSERT INTO public.ban_proposals(proposed_by,target_user_id,reason) VALUES ('21000000-0000-0000-0000-000000000003','21000000-0000-0000-0000-000000000003','reason')$stmt$, '23514', 'ban_proposals_people_ck');
SELECT pg_temp.expect_fail('pending ban proposal requires reason', $stmt$INSERT INTO public.ban_proposals(proposed_by,target_user_id) VALUES ('21000000-0000-0000-0000-000000000003','21000000-0000-0000-0000-000000000001')$stmt$, '23514', 'ban_proposals_reason_ck');
INSERT INTO public.ban_proposals(id,proposed_by,target_user_id,reason) VALUES ('25000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','21000000-0000-0000-0000-000000000001','Reason');
SELECT pg_temp.expect_fail('only one pending ban proposed per target', $stmt$INSERT INTO public.ban_proposals(proposed_by,target_user_id,reason) VALUES ('21000000-0000-0000-0000-000000000003','21000000-0000-0000-0000-000000000001','Duplicate')$stmt$, '23505', 'ban_proposals_pending_target_uq');
SELECT pg_temp.expect_fail('target-deleted closure has no human decider', $stmt$UPDATE public.ban_proposals SET status='target_deleted',closed_at=now(),decided_by='21000000-0000-0000-0000-000000000004' WHERE id='25000000-0000-0000-0000-000000000001'$stmt$, '23514', 'ban_proposals_decider_ck');
UPDATE public.ban_proposals SET status='target_deleted',closed_at=now(),reason=NULL WHERE id='25000000-0000-0000-0000-000000000001';
DO $case$ BEGIN
    IF NOT (EXISTS (SELECT FROM public.ban_proposals WHERE id='25000000-0000-0000-0000-000000000001' AND closed_at IS NOT NULL AND reason IS NULL AND decided_by IS NULL) AND NOT EXISTS (SELECT FROM public.ban_proposals WHERE target_user_id='21000000-0000-0000-0000-000000000001' AND status='pending')) THEN RAISE EXCEPTION 'FAIL deleted target allows reason redaction and releases pending uniqueness'; END IF;
    RAISE NOTICE 'PASS deleted target allows reason redaction and releases pending uniqueness';
END $case$;
SELECT pg_temp.expect_fail('log requires a target', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','review_hidden')$stmt$, '23514', 'moderation_log_target_ck');
SELECT pg_temp.expect_fail('log cannot target two entities', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_review_id,target_user_id) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','review_hidden','22000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000001')$stmt$, '23514', 'moderation_log_target_ck');
SELECT pg_temp.expect_fail('log cannot use two sources', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_review_id,source_report_id,source_ban_proposal_id) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','review_hidden','22000000-0000-0000-0000-000000000001','23000000-0000-0000-0000-000000000001','25000000-0000-0000-0000-000000000001')$stmt$, '23514', 'moderation_log_source_ck');
SELECT pg_temp.expect_fail('human action requires actor', $stmt$INSERT INTO public.moderation_log(operation_id,action,target_review_id) VALUES ('26000000-0000-0000-0000-000000000001','review_hidden','22000000-0000-0000-0000-000000000001')$stmt$, '23514', 'moderation_log_actor_ck');
SELECT pg_temp.expect_fail('system action cannot have human actor', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_game_proposal_id) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','proposal_stale','24000000-0000-0000-0000-000000000001')$stmt$, '23514', 'moderation_log_actor_ck');
SELECT pg_temp.expect_fail('unknown audit action rejected', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_review_id) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','unknown_action','22000000-0000-0000-0000-000000000001')$stmt$, '23514', 'moderation_log_action_ck');
SELECT pg_temp.expect_fail('audit state must be object', $stmt$INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_review_id,new_state) VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','review_hidden','22000000-0000-0000-0000-000000000001','[]')$stmt$, '23514', 'moderation_log_states_ck');
INSERT INTO public.moderation_log(operation_id,actor_user_id,action,target_review_id,source_report_id,previous_state,new_state)
VALUES ('26000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000003','review_hidden','22000000-0000-0000-0000-000000000001','23000000-0000-0000-0000-000000000001','{"moderation_state":"visible"}','{"moderation_state":"hidden"}');
INSERT INTO public.moderation_log(operation_id,action,target_game_proposal_id)
VALUES ('26000000-0000-0000-0000-000000000001','proposal_stale','24000000-0000-0000-0000-000000000001');
INSERT INTO public.moderation_log(operation_id,action,target_ban_proposal_id)
VALUES ('26000000-0000-0000-0000-000000000001','proposal_closed_target_deleted','25000000-0000-0000-0000-000000000001');
DO $case$ BEGIN
    IF NOT ((SELECT count(*) FROM public.moderation_log WHERE operation_id='26000000-0000-0000-0000-000000000001')=3) THEN RAISE EXCEPTION 'FAIL system and human audit rows can coexist in one operation'; END IF;
    RAISE NOTICE 'PASS system and human audit rows can coexist in one operation';
END $case$;
DO $case$ BEGIN
    IF NOT ((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity)=13 AND (SELECT count(*) FROM pg_policies WHERE schemaname='public')=0) THEN RAISE EXCEPTION 'FAIL all 13 application tables enable RLS without client policies'; END IF;
    RAISE NOTICE 'PASS all 13 application tables enable RLS without client policies';
END $case$;
GRANT SELECT ON public.reviews, public.reports, public.game_proposals, public.ban_proposals, public.moderation_log TO anon, authenticated;
DO $case$
DECLARE r text; t text; n integer;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
        EXECUTE format('SET ROLE %I', r);
        FOREACH t IN ARRAY ARRAY['reviews','reports','game_proposals','ban_proposals','moderation_log'] LOOP
            EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
            IF n <> 0 THEN RAISE EXCEPTION 'FAIL moderation RLS: %/%',r,t; END IF;
        END LOOP;
        RAISE NOTICE 'PASS % has no direct read access to moderation rows', r;
        RESET ROLE;
    END LOOP;
END $case$;
