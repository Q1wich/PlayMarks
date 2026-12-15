const MIN_RATING_COUNT = 5;
const CRITERIA = {
    story: 'story_score',
    gameplay: 'gameplay_score',
    graphics: 'graphics_score',
    technical: 'technical_score',
    atmosphere: 'atmosphere_score',
};
const nameOrder = new Intl.Collator('uk', { sensitivity: 'base' });

const visibleReviews = `
    FROM public.reviews r JOIN public.users u ON u.id = r.user_id
    WHERE r.moderation_state = 'visible' AND r.deleted_by_author_at IS NULL
      AND u.deleted_at IS NULL
`;
const genreItems = `
    SELECT jsonb_agg(jsonb_build_object('id', ge.id, 'name', ge.name)
                     ORDER BY lower(ge.name), ge.id)
    FROM public.game_genres gg JOIN public.genres ge ON ge.id = gg.genre_id
    WHERE gg.game_id = g.id
`;

const cardQuery = `
    SELECT g.id, g.title, g.cover_path, g.release_year,
           COALESCE((${genreItems}), '[]'::jsonb) AS genres,
           round(ratings.mean)::integer AS score, ratings.count AS review_count
    FROM public.games g
    CROSS JOIN LATERAL (
        SELECT avg(r.overall_score) AS mean, count(*)::integer AS count
        ${visibleReviews} AND r.game_id = g.id
    ) ratings
    WHERE g.archived_at IS NULL
      AND ($1::text = '' OR strpos(lower(g.title), lower($1::text)) > 0)
      AND NOT EXISTS (
          SELECT FROM unnest($2::uuid[]) selected(id)
          WHERE NOT EXISTS (
              SELECT FROM public.game_genres gg
              WHERE gg.game_id = g.id AND gg.genre_id = selected.id
          )
      )
      AND (
          cardinality($3::uuid[]) = 0
          OR EXISTS (
              SELECT FROM public.game_platforms gp
              WHERE gp.game_id = g.id AND gp.platform_id = ANY($3::uuid[])
          )
      )
      AND ($4::smallint IS NULL OR g.release_year = $4::smallint)
    ORDER BY CASE WHEN ratings.count >= $5::integer THEN ratings.mean END DESC NULLS LAST,
             lower(g.title), g.id
`;

const ratingColumns = ['overall_score', ...Object.values(CRITERIA)];
const ratingSelect = ratingColumns.map(column => `
    round(avg(r.${column}))::integer AS ${column}_mean,
    count(r.${column})::integer AS ${column}_count
`).join(', ');

const gameQuery = `
    SELECT g.id, g.title, g.cover_path, g.release_year, g.description, g.developer, g.publisher,
           (g.archived_at IS NOT NULL) AS archived,
           COALESCE((${genreItems}), '[]'::jsonb) AS genres,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'stores',
               COALESCE((SELECT jsonb_agg(jsonb_build_object('store', sl.store_name, 'url', sl.url)
                        ORDER BY sl.store_name)
                        FROM public.game_store_links sl
                        WHERE sl.game_id = gp.game_id AND sl.platform_id = gp.platform_id),
                        '[]'::jsonb)) ORDER BY lower(p.name), p.id)
               FROM public.game_platforms gp JOIN public.platforms p ON p.id = gp.platform_id
               WHERE gp.game_id = g.id), '[]'::jsonb) AS platforms,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'type', m.media_type,
             'storagePath', m.storage_path, 'externalUrl', m.external_url)
             ORDER BY m.sort_order, m.id)
             FROM public.game_media m WHERE m.game_id = g.id), '[]'::jsonb) AS media,
           ratings.*
    FROM public.games g
    CROSS JOIN LATERAL (
        SELECT ${ratingSelect}
        ${visibleReviews} AND r.game_id = g.id
    ) ratings
    WHERE g.id = $1::uuid
`;

const filterQuery = `
    SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name))
                 FROM public.genres g WHERE g.is_active), '[]'::jsonb) AS genres,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name))
                 FROM public.platforms p WHERE p.is_active), '[]'::jsonb) AS platforms,
           ARRAY(SELECT DISTINCT release_year FROM public.games
                 WHERE archived_at IS NULL ORDER BY release_year DESC) AS years
`;

const reviewQuery = `
    WITH visible AS (
        SELECT r.id, r.body, r.created_at, r.updated_at, r.overall_score,
               r.story_score, r.gameplay_score, r.graphics_score, r.technical_score, r.atmosphere_score,
               u.id AS author_id,
               CASE WHEN u.blocked_at IS NULL THEN u.nickname ELSE 'Заблокований користувач' END AS nickname,
               CASE WHEN u.blocked_at IS NULL THEN u.avatar_path END AS avatar_path,
               (u.blocked_at IS NOT NULL) AS author_blocked
        ${visibleReviews} AND r.game_id = $1::uuid
    )
    SELECT (SELECT count(*)::integer FROM visible) AS total,
           COALESCE((SELECT jsonb_agg(to_jsonb(rows) ORDER BY rows.created_at DESC, rows.id)
                    FROM (SELECT * FROM visible ORDER BY created_at DESC, id
                          LIMIT $2::integer OFFSET $3::integer) rows), '[]'::jsonb) AS items
    FROM public.games g WHERE g.id = $1::uuid
`;

function summary(count, score) {
    return { average: count >= MIN_RATING_COUNT ? score : null, count };
}
function compareNames(a, b) {
    return nameOrder.compare(a.title ?? a.name, b.title ?? b.name) || a.id.localeCompare(b.id);
}
function baseCard(row, rating) {
    return {
        id: row.id, title: row.title, coverPath: row.cover_path, releaseYear: row.release_year,
        genres: row.genres, rating, reviewCount: rating.count,
    };
}

export function createCatalog(db) {
    return {
        async listGames(filters, pageSize) {
            const { q, genreIds, platformIds, year, sort, page } = filters;
            const { rows } = await db.query(cardQuery, [q, genreIds, platformIds, year, MIN_RATING_COUNT]);
            if (sort === 'name') rows.sort(compareNames);
            if (sort === 'year') rows.sort((a, b) => b.release_year - a.release_year || compareNames(a, b));
            // Rating order is numeric in PostgreSQL, before converting to rounded display values.
            const start = (page - 1) * pageSize;
            return {
                total: rows.length,
                items: rows.slice(start, start + pageSize)
                    .map(row => baseCard(row, summary(row.review_count, row.score))),
            };
        },

        async getFilters() {
            const { rows: [row] } = await db.query(filterQuery);
            return { genres: row.genres.sort(compareNames), platforms: row.platforms.sort(compareNames), years: row.years };
        },

        async getGame(id) {
            const { rows: [row] } = await db.query(gameQuery, [id]);
            if (!row) return null;
            const rating = summary(row.overall_score_count, row.overall_score_mean);
            return {
                ...baseCard(row, rating),
                description: row.description, developer: row.developer, publisher: row.publisher,
                archived: row.archived, platforms: row.platforms, media: row.media,
                criteria: Object.fromEntries(Object.entries(CRITERIA)
                    .map(([name, column]) => [name, summary(row[column + '_count'], row[column + '_mean'])])),
            };
        },

        async getReviews(id, page, pageSize) {
            const { rows: [row] } = await db.query(reviewQuery, [id, pageSize, (page - 1) * pageSize]);
            if (!row) return null;
            return {
                total: row.total,
                items: row.items.map(review => ({
                    id: review.id, body: review.body, createdAt: review.created_at, updatedAt: review.updated_at,
                    overallScore: review.overall_score,
                    scores: Object.fromEntries(Object.entries(CRITERIA).map(([name, col]) => [name, review[col]])),
                    author: {
                        id: review.author_id, nickname: review.nickname,
                        avatarPath: review.avatar_path, isBlocked: review.author_blocked,
                    },
                })),
            };
        },
    };
}
