-- DRAFT. Apply only after review, as the migration administrator in game-reviews-dev.
-- Does not enable login or set a password. Keep the password out of SQL and version control.
-- Requires 001 and 002. Existing catalog_read is an error: no existing role is taken over.

BEGIN;

CREATE ROLE catalog_read
    NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;

GRANT USAGE ON SCHEMA public TO catalog_read;
GRANT SELECT (id, title, cover_path, release_year, description, developer, publisher, archived_at)
    ON TABLE public.games TO catalog_read;
GRANT SELECT (id, name, is_active)
    ON TABLE public.genres TO catalog_read;
GRANT SELECT (id, name, is_active)
    ON TABLE public.platforms TO catalog_read;
GRANT SELECT (game_id, genre_id)
    ON TABLE public.game_genres TO catalog_read;
GRANT SELECT (game_id, platform_id)
    ON TABLE public.game_platforms TO catalog_read;
GRANT SELECT (game_id, platform_id, store_name, url)
    ON TABLE public.game_store_links TO catalog_read;
GRANT SELECT (id, game_id, media_type, storage_path, external_url, sort_order)
    ON TABLE public.game_media TO catalog_read;
GRANT SELECT (id, nickname, avatar_path, blocked_at, deleted_at)
    ON TABLE public.users TO catalog_read;
GRANT SELECT (id, user_id, game_id, body, created_at, updated_at, overall_score, story_score,
        gameplay_score, graphics_score, technical_score, atmosphere_score,
        moderation_state, deleted_by_author_at)
    ON TABLE public.reviews TO catalog_read;

CREATE POLICY catalog_read_select ON public.games
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.genres
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.platforms
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.game_genres
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.game_platforms
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.game_store_links
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_select ON public.game_media
    FOR SELECT TO catalog_read USING (true);

-- Restrictive policies keep these filters in force if another policy grants SELECT to PUBLIC.
CREATE POLICY catalog_read_select ON public.users
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_live_author ON public.users AS RESTRICTIVE
    FOR SELECT TO catalog_read USING (deleted_at IS NULL);

CREATE POLICY catalog_read_select ON public.reviews
    FOR SELECT TO catalog_read USING (true);
CREATE POLICY catalog_read_visible_review ON public.reviews AS RESTRICTIVE
    FOR SELECT TO catalog_read USING (
        moderation_state = 'visible'
        AND deleted_by_author_at IS NULL
        AND EXISTS (
            SELECT 1 FROM public.users AS author
            WHERE author.id = user_id AND author.deleted_at IS NULL
        )
    );

-- Abort rather than quietly accepting unexpected permissions via PUBLIC or disabled RLS.
DO $guard$
BEGIN
    IF has_schema_privilege('catalog_read', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'catalog_read unexpectedly has CREATE on public';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
          AND (
            (c.relname IN ('games', 'genres', 'platforms', 'game_genres', 'game_platforms', 'game_store_links', 'game_media', 'users', 'reviews')
             AND NOT c.relrowsecurity)
            OR has_table_privilege('catalog_read', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER')
            OR has_any_column_privilege('catalog_read', c.oid, 'INSERT, UPDATE')
          )
    ) THEN
        RAISE EXCEPTION 'Required RLS is off or catalog_read has unexpected public-table privileges';
    END IF;

    IF has_any_column_privilege('catalog_read', 'auth.users', 'SELECT')
        OR EXISTS (
            SELECT 1 FROM pg_catalog.pg_class c
            JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
              AND c.relname IN ('reports', 'game_proposals', 'ban_proposals', 'moderation_log')
              AND has_any_column_privilege('catalog_read', c.oid, 'SELECT')
        )
        OR has_column_privilege('catalog_read', 'public.users', 'auth_user_id', 'SELECT')
        OR has_column_privilege('catalog_read', 'public.users', 'block_reason', 'SELECT')
    THEN
        RAISE EXCEPTION 'catalog_read has unexpected access to private data';
    END IF;
END;
$guard$;

COMMIT;
