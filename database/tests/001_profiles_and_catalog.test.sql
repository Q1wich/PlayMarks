SET client_min_messages = notice;

CREATE OR REPLACE FUNCTION pg_temp.expect_fail(label text, statement text, wanted text, expected_constraint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $body$
DECLARE got text; con text;
BEGIN
    BEGIN
        EXECUTE statement;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS got = RETURNED_SQLSTATE, con = CONSTRAINT_NAME;
        IF NOT (got = ANY(string_to_array(wanted, '|'))) OR (expected_constraint IS NOT NULL AND con IS DISTINCT FROM expected_constraint) THEN
            RAISE EXCEPTION 'FAIL %: expected % / %, got % / %', label, wanted, expected_constraint, got, con;
        END IF;
        RAISE NOTICE 'PASS %', label;
        RETURN;
    END;
    RAISE EXCEPTION 'FAIL %: statement unexpectedly succeeded', label;
END;
$body$;

DO $body$
BEGIN
    IF (SELECT count(*) FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
          AND c.relname IN ('users','games','genres','platforms','game_genres','game_platforms','game_store_links','game_media')) <> 8
        OR (SELECT count(*) FROM pg_catalog.pg_policies WHERE schemaname = 'public') <> 0 THEN
        RAISE EXCEPTION 'FAIL eight RLS tables without policies';
    END IF;
    RAISE NOTICE 'PASS eight RLS tables without policies';
END
$body$;

INSERT INTO auth.users (id) VALUES ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
INSERT INTO public.users (id, auth_user_id, nickname) VALUES ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'PlayerOne');

SELECT pg_temp.expect_fail('case and trim nickname collision', $$INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000002',' playerone ')$$, '23505', 'users_nickname_ci_uq');
SELECT pg_temp.expect_fail('nickname minimum length', $$INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000002','ab')$$, '23514', 'users_nickname_ck');
SELECT pg_temp.expect_fail('nickname maximum length', $$INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000002',repeat('a',25))$$, '23514', 'users_nickname_ck');
SELECT pg_temp.expect_fail('Auth ID cannot be linked twice', $$INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000001','PlayerTwo')$$, '23505', 'users_auth_user_id_key');
SELECT pg_temp.expect_fail('unknown Auth user rejected', $$INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000009','UnknownPlayer')$$, '23503', 'users_auth_user_id_fkey');
SELECT pg_temp.expect_fail('invalid role rejected', $$UPDATE public.users SET role='owner' WHERE nickname='PlayerOne'$$, '23514', 'users_role_ck');
SELECT pg_temp.expect_fail('blocked user requires reason', $$UPDATE public.users SET blocked_at=now() WHERE nickname='PlayerOne'$$, '23514', 'users_block_ck');
SELECT pg_temp.expect_fail('unblocked user cannot keep reason', $$UPDATE public.users SET block_reason='reason' WHERE nickname='PlayerOne'$$, '23514', 'users_block_ck');
SELECT pg_temp.expect_fail('active profile must be detached first', $$DELETE FROM auth.users WHERE id='10000000-0000-0000-0000-000000000001'$$, '23503|23001', 'users_auth_user_id_fkey');
SELECT pg_temp.expect_fail('deleted user cannot retain identifying profile fields', $$UPDATE public.users SET deleted_at=now() WHERE nickname='PlayerOne'$$, '23514', 'users_lifecycle_ck');

UPDATE public.users SET blocked_at=now(),block_reason='Rules violation' WHERE nickname='PlayerOne';
UPDATE public.users SET deleted_at=now(),auth_user_id=NULL,nickname=NULL,blocked_at=NULL,block_reason=NULL WHERE nickname='PlayerOne';
DELETE FROM auth.users WHERE id='10000000-0000-0000-0000-000000000001';
INSERT INTO public.users(auth_user_id,nickname) VALUES ('10000000-0000-0000-0000-000000000002','playerone');
DO $body$ BEGIN
    IF (SELECT count(*) FROM public.users WHERE deleted_at IS NOT NULL) <> 1
       OR (SELECT count(*) FROM public.users WHERE nickname='playerone' AND role='user') <> 1 THEN
        RAISE EXCEPTION 'FAIL nickname reuse after account deletion';
    END IF;
    RAISE NOTICE 'PASS nickname reuse after account deletion';
END $body$;

INSERT INTO public.games(id,title,release_year,description,cover_path)
VALUES ('30000000-0000-0000-0000-000000000001','Test Game',2024,'Description','covers/001.webp');
SELECT pg_temp.expect_fail('game title max length', $$UPDATE public.games SET title=repeat('a',161)$$, '23514', 'games_title_ck');
SELECT pg_temp.expect_fail('valid game release year', $$UPDATE public.games SET release_year=0$$, '23514', 'games_year_ck');
SELECT pg_temp.expect_fail('nonempty game description', $$UPDATE public.games SET description=E' \t'$$, '23514', 'games_description_ck');
SELECT pg_temp.expect_fail('developer max length', $$UPDATE public.games SET developer=repeat('a',121)$$, '23514', 'games_developer_ck');
SELECT pg_temp.expect_fail('valid catalog revision', $$UPDATE public.games SET catalog_revision=0$$, '23514', 'games_revision_ck');

INSERT INTO public.genres(id,name) VALUES ('40000000-0000-0000-0000-000000000001','RPG');
INSERT INTO public.platforms(id,name) VALUES ('50000000-0000-0000-0000-000000000001','PC'),('50000000-0000-0000-0000-000000000002','Xbox');
INSERT INTO public.game_genres VALUES ('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001');
INSERT INTO public.game_platforms VALUES ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001');
SELECT pg_temp.expect_fail('genre normalized uniqueness', $$INSERT INTO public.genres(name) VALUES (' rpg ')$$, '23505', 'genres_name_ci_uq');
SELECT pg_temp.expect_fail('platform normalized uniqueness', $$INSERT INTO public.platforms(name) VALUES (' pc ')$$, '23505', 'platforms_name_ci_uq');
SELECT pg_temp.expect_fail('duplicate game and genre', $$INSERT INTO public.game_genres SELECT * FROM public.game_genres$$, '23505', 'game_genres_pkey');
SELECT pg_temp.expect_fail('duplicate game and platform', $$INSERT INTO public.game_platforms SELECT * FROM public.game_platforms$$, '23505', 'game_platforms_pkey');

INSERT INTO public.game_store_links(game_id,platform_id,store_name,url)
VALUES ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','steam','https://example.com/steam'),
       ('30000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','epic','https://example.com/epic');
DO $body$ BEGIN
    IF (SELECT count(*) FROM public.game_store_links) <> 2 THEN RAISE EXCEPTION 'FAIL two stores on the same platform'; END IF;
    RAISE NOTICE 'PASS two stores on the same platform';
END $body$;
SELECT pg_temp.expect_fail('reject store on unlinked platform', $$UPDATE public.game_store_links SET platform_id='50000000-0000-0000-0000-000000000002' WHERE store_name='steam'$$, '23503', 'game_store_links_platform_fk');
SELECT pg_temp.expect_fail('restrict deletion while store link exists', $$DELETE FROM public.game_platforms$$, '23503|23001', 'game_store_links_platform_fk');
SELECT pg_temp.expect_fail('duplicate store on same game and platform', $$UPDATE public.game_store_links SET store_name='steam' WHERE store_name='epic'$$, '23505', 'game_store_links_store_uq');
SELECT pg_temp.expect_fail('reject unknown store code', $$UPDATE public.game_store_links SET store_name='other' WHERE store_name='epic'$$, '23514', 'game_store_links_store_ck');

INSERT INTO public.game_media(game_id,media_type,storage_path,external_url)
VALUES ('30000000-0000-0000-0000-000000000001','screenshot','screens/test.webp',NULL),
       ('30000000-0000-0000-0000-000000000001','trailer',NULL,'https://example.com/trailer');
DO $body$ BEGIN
    IF (SELECT count(*) FROM public.game_media) <> 2 THEN RAISE EXCEPTION 'FAIL valid screenshot and trailer'; END IF;
    RAISE NOTICE 'PASS valid screenshot and trailer';
END $body$;
SELECT pg_temp.expect_fail('screenshot cannot also carry URL', $$UPDATE public.game_media SET external_url='https://example.com/test' WHERE media_type='screenshot'$$, '23514', 'game_media_type_payload_ck');
SELECT pg_temp.expect_fail('screenshot must have file path', $$UPDATE public.game_media SET storage_path=NULL WHERE media_type='screenshot'$$, '23514', 'game_media_type_payload_ck');
SELECT pg_temp.expect_fail('trailer must have URL', $$UPDATE public.game_media SET external_url=NULL WHERE media_type='trailer'$$, '23514', 'game_media_type_payload_ck');
SELECT pg_temp.expect_fail('trailer cannot have file path', $$UPDATE public.game_media SET storage_path='trailers/test.mp4' WHERE media_type='trailer'$$, '23514', 'game_media_type_payload_ck');
SELECT pg_temp.expect_fail('media order must be nonnegative', $$UPDATE public.game_media SET sort_order=-1$$, '23514', 'game_media_sort_order_ck');

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT ON public.games TO anon, authenticated;
GRANT SELECT ON public.users, public.genres, public.platforms, public.game_genres, public.game_platforms, public.game_store_links, public.game_media TO anon, authenticated;
DO $body$
DECLARE r text; t text; n integer; denied boolean;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
        EXECUTE format('SET ROLE %I', r);
        FOREACH t IN ARRAY ARRAY['users','games','genres','platforms','game_genres','game_platforms','game_store_links','game_media'] LOOP
            EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
            IF n <> 0 THEN RAISE EXCEPTION 'FAIL RLS read isolation: %/%',r,t; END IF;
        END LOOP;
        denied := false;
        BEGIN
            INSERT INTO public.games(title,release_year,description,cover_path) VALUES ('Forbidden',2024,'Description','covers/002.webp');
        EXCEPTION WHEN insufficient_privilege THEN
            denied := true;
        END;
        IF NOT denied THEN RAISE EXCEPTION 'FAIL RLS write isolation: %', r; END IF;
        RAISE NOTICE 'PASS % reads zero rows across eight tables and cannot insert a game', r;
        RESET ROLE;
    END LOOP;
END
$body$;
