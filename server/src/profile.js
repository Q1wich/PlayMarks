import express from 'express';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const selectProfile = `
    SELECT id, nickname, avatar_path, (blocked_at IS NOT NULL) AS blocked
    FROM public.users WHERE auth_user_id = $1::uuid AND deleted_at IS NULL
`;
const insertProfile = `
    INSERT INTO public.users (auth_user_id, nickname) VALUES ($1::uuid, $2)
    ON CONFLICT (auth_user_id) DO NOTHING
    RETURNING id, nickname, avatar_path, (blocked_at IS NOT NULL) AS blocked
`;

const errors = {
    unauthenticated: [401, 'Потрібно увійти в акаунт.'],
    auth_unavailable: [503, 'Не вдалося перевірити сесію. Спробуй ще раз.'],
    profile_required: [403, 'Спочатку заверш реєстрацію профілю.'],
    invalid_nickname: [400, 'Нік має містити від 3 до 24 символів.'],
    invalid_body: [400, 'Надішли лише поле nickname у форматі JSON.'],
    profile_not_found: [410, 'Цей акаунт видалено.'],
    nickname_taken: [409, 'Цей нік уже зайнятий.'],
};
function fail(res, key) {
    const [status, message] = errors[key];
    if (status === 401) res.set('WWW-Authenticate', 'Bearer');
    return res.status(status).json({ error: { code: key, message } });
}

export function createAuthVerifier({ projectRef, publishableKey, fetcher = fetch }) {
    if (!/^[a-z0-9]{20}$/.test(projectRef) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
        throw new Error('Invalid Supabase project ref or publishable key.');
    }
    const endpoint = 'https://' + projectRef + '.supabase.co/auth/v1/user';
    return async token => {
        const response = await fetcher(endpoint, {
            method: 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
            headers: { Authorization: 'Bearer ' + token, apikey: publishableKey, Accept: 'application/json' },
        });
        if (response.status === 401 || response.status === 403) return null;
        if (!response.ok) throw new Error('Supabase Auth returned an unexpected status.');
        const data = await response.json();
        if (typeof data?.id !== 'string' || !UUID.test(data.id)) throw new Error('Invalid Auth response.');
        return data.id.toLowerCase();
    };
}
function serialize(row) {
    return { id: row.id, nickname: row.nickname, avatarPath: row.avatar_path, blocked: row.blocked };
}

export function createProfileStore(withTransaction) {
    async function ownTransaction(authId, task) {
        if (!UUID.test(authId)) throw new Error('Invalid verified Auth ID.');
        return withTransaction(async connection => {
            await connection.query("SELECT set_config('app.profile_auth_id', $1, true)", [authId]);
            return task(connection);
        });
    }
    async function find(authId) {
        return ownTransaction(authId, async db => (await db.query(selectProfile, [authId])).rows[0] ?? null);
    }
    async function provision(authId, nickname) {
        try {
            return await ownTransaction(authId, async db => {
                const previous = (await db.query(selectProfile, [authId])).rows[0];
                if (previous) return { profile: previous, created: false };
                const added = (await db.query(insertProfile, [authId, nickname])).rows[0];
                if (added) return { profile: added, created: true };
                // Separate statement under READ COMMITTED: see the transaction which won the insert.
                const winner = (await db.query(selectProfile, [authId])).rows[0];
                if (!winner) throw new Error('Profile was not visible after conflict.');
                return { profile: winner, created: false };
            });
        } catch (error) {
            if (error.code !== '23505' || error.constraint !== 'users_nickname_ci_uq') throw error;
            const winner = await find(authId);
            return winner ? { profile: winner, created: false } : null;
        }
    }
    return { find, provision };
}

export function createProfileRouter({ verifyAccessToken, profiles }) {
    const router = express.Router();
    router.use(async (req, res, next) => {
        const bearer = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization') ?? '');
        if (!bearer || bearer[1].length > 8192) return fail(res, 'unauthenticated');
        let user;
        try { user = await verifyAccessToken(bearer[1]); }
        catch { return fail(res, 'auth_unavailable'); }
        if (typeof user !== 'string' || !UUID.test(user)) return fail(res, 'unauthenticated');
        req.profileAuthId = user;
        next();
    });
    router.get('/', async (req, res) => {
        const profile = await profiles.find(req.profileAuthId);
        if (!profile) return fail(res, 'profile_required');
        res.json(serialize(profile));
    });
    router.post('/', express.json({ limit: '2kb' }), async (req, res) => {
        const body = req.body;
        if (!body || typeof body !== 'object' || Array.isArray(body)
                || Object.keys(body).length !== 1 || !Object.hasOwn(body, 'nickname')
                || typeof body.nickname !== 'string') return fail(res, 'invalid_body');
        const nick = body.nickname.trim();
        const length = [...nick].length;
        if (length < 3 || length > 24 || /[\p{Cc}\p{Cf}]/u.test(nick)) return fail(res, 'invalid_nickname');
        const result = await profiles.provision(req.profileAuthId, nick);
        if (!result) return fail(res, 'nickname_taken');
        res.status(result.created ? 201 : 200).json(serialize(result.profile));
    });
    router.use((error, _req, res, next) => {
        if (error.code === 'PF404') return fail(res, 'profile_not_found');
        if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') return fail(res, 'invalid_body');
        next(error);
    });
    return router;
}
