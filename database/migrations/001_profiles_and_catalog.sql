-- 001_profiles_and_catalog.sql
-- ER v3.1. Supabase provides auth.users; this migration does not create it.
-- Application access is authorized by Express. No client RLS policies here.
-- Apply once, in a Supabase test database first.
BEGIN;

CREATE TABLE public.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id uuid UNIQUE REFERENCES auth.users (id) ON DELETE RESTRICT,
    nickname text,
    avatar_path text,
    role text NOT NULL DEFAULT 'user',
    created_at timestamptz NOT NULL DEFAULT now(),
    blocked_at timestamptz,
    block_reason text,
    deleted_at timestamptz,
    CONSTRAINT users_role_ck CHECK (role IN ('user', 'moderator', 'admin')),
    CONSTRAINT users_nickname_ck CHECK (
        nickname IS NULL OR (
            char_length(btrim(nickname)) BETWEEN 3 AND 24
            AND nickname ~ '[^[:space:]]'
        )
    ),
    CONSTRAINT users_avatar_path_ck CHECK (
        avatar_path IS NULL OR avatar_path ~ '[^[:space:]]'
    ),
    CONSTRAINT users_lifecycle_ck CHECK (
        (deleted_at IS NULL AND auth_user_id IS NOT NULL AND nickname IS NOT NULL)
        OR
        (deleted_at IS NOT NULL AND auth_user_id IS NULL AND nickname IS NULL
            AND avatar_path IS NULL AND blocked_at IS NULL AND block_reason IS NULL)
    ),
    CONSTRAINT users_block_ck CHECK (
        (blocked_at IS NULL AND block_reason IS NULL)
        OR
        (blocked_at IS NOT NULL AND deleted_at IS NULL AND block_reason IS NOT NULL
            AND block_reason ~ '[^[:space:]]' AND char_length(block_reason) <= 1000)
    )
);

CREATE UNIQUE INDEX users_nickname_ci_uq
    ON public.users (lower(btrim(nickname)))
    WHERE nickname IS NOT NULL;

CREATE TABLE public.games (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    release_year smallint NOT NULL,
    description text NOT NULL,
    cover_path text NOT NULL,
    developer text,
    publisher text,
    catalog_revision integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz,
    CONSTRAINT games_title_ck CHECK (title ~ '[^[:space:]]' AND char_length(title) <= 160),
    CONSTRAINT games_year_ck CHECK (release_year > 0),
    CONSTRAINT games_description_ck CHECK (
        description ~ '[^[:space:]]' AND char_length(description) <= 5000
    ),
    CONSTRAINT games_cover_path_ck CHECK (cover_path ~ '[^[:space:]]'),
    CONSTRAINT games_developer_ck CHECK (developer IS NULL OR char_length(developer) <= 120),
    CONSTRAINT games_publisher_ck CHECK (publisher IS NULL OR char_length(publisher) <= 120),
    CONSTRAINT games_revision_ck CHECK (catalog_revision > 0)
);

CREATE INDEX games_active_release_year_idx
    ON public.games (release_year) WHERE archived_at IS NULL;

CREATE TABLE public.genres (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT genres_name_ck CHECK (name ~ '[^[:space:]]')
);

CREATE UNIQUE INDEX genres_name_ci_uq ON public.genres (lower(btrim(name)));

CREATE TABLE public.platforms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT platforms_name_ck CHECK (name ~ '[^[:space:]]')
);

CREATE UNIQUE INDEX platforms_name_ci_uq ON public.platforms (lower(btrim(name)));

CREATE TABLE public.game_genres (
    game_id uuid NOT NULL REFERENCES public.games (id) ON DELETE RESTRICT,
    genre_id uuid NOT NULL REFERENCES public.genres (id) ON DELETE RESTRICT,
    PRIMARY KEY (game_id, genre_id)
);

CREATE INDEX game_genres_genre_game_idx ON public.game_genres (genre_id, game_id);

CREATE TABLE public.game_platforms (
    game_id uuid NOT NULL REFERENCES public.games (id) ON DELETE RESTRICT,
    platform_id uuid NOT NULL REFERENCES public.platforms (id) ON DELETE RESTRICT,
    PRIMARY KEY (game_id, platform_id)
);

CREATE INDEX game_platforms_platform_game_idx ON public.game_platforms (platform_id, game_id);

CREATE TABLE public.game_store_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL,
    platform_id uuid NOT NULL,
    store_name text NOT NULL,
    url text NOT NULL,
    CONSTRAINT game_store_links_platform_fk
        FOREIGN KEY (game_id, platform_id)
        REFERENCES public.game_platforms (game_id, platform_id) ON DELETE RESTRICT,
    CONSTRAINT game_store_links_store_uq UNIQUE (game_id, platform_id, store_name),
    CONSTRAINT game_store_links_store_ck CHECK (
        store_name IN ('steam', 'epic', 'gog', 'playstation', 'xbox', 'nintendo')
    ),
    CONSTRAINT game_store_links_url_ck CHECK (url ~ '[^[:space:]]')
);

CREATE TABLE public.game_media (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL REFERENCES public.games (id) ON DELETE RESTRICT,
    media_type text NOT NULL,
    storage_path text,
    external_url text,
    sort_order integer NOT NULL DEFAULT 0,
    CONSTRAINT game_media_type_payload_ck CHECK (
        (media_type = 'screenshot' AND storage_path IS NOT NULL
            AND storage_path ~ '[^[:space:]]' AND external_url IS NULL)
        OR
        (media_type = 'trailer' AND storage_path IS NULL AND external_url IS NOT NULL
            AND external_url ~ '[^[:space:]]')
    ),
    CONSTRAINT game_media_sort_order_ck CHECK (sort_order >= 0)
);

CREATE INDEX game_media_game_sort_idx ON public.game_media (game_id, sort_order, id);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_store_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_media ENABLE ROW LEVEL SECURITY;

-- Express checks URL validity, active lookups and required genre/platform.
-- Express also maintains updated_at and catalog_revision in its transaction.
COMMIT;
