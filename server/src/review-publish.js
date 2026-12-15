import express from 'express';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const criteria = ['story', 'gameplay', 'graphics', 'technical', 'atmosphere'];
const isScore = value => Number.isInteger(value) && value >= 0 && value <= 100;
const errorBySqlState = new Map([
    ['RV001', [403, 'profile_required', 'Спочатку заверш реєстрацію профілю.']],
    ['RV002', [403, 'account_blocked', 'Заблокований акаунт не може публікувати відгуки.']],
    ['RV003', [404, 'game_not_found', 'Гру не знайдено.']],
    ['RV004', [409, 'game_archived', 'До архівної гри не можна додати відгук.']],
    ['RV005', [409, 'review_exists', 'Ти вже маєш відгук для цієї гри.']],
    ['RV006', [404, 'own_review_not_found', 'Твій відгук не знайдено.']],
    ['RV007', [409, 'review_pending', 'Відгук на перевірці не можна редагувати.']],
    ['23514', [400, 'invalid_review', 'Перевір текст і оцінки.']],
]);
function sendError(res, [status, code, message]) {
    if (status === 401) res.set('WWW-Authenticate','Bearer');
    return res.status(status).json({ error: { code, message } });
}

export function readReviewInput(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)
        || Object.keys(input).some(k => !['body', 'overallScore', 'scores'].includes(k))) return null;
    if (typeof input.body !== 'string' || !isScore(input.overallScore)) return null;
    const body = input.body.trim();
    if (!body || [...body].length > 5000 || body.includes('\0')) return null;
    const scores = input.scores === undefined ? {} : input.scores;
    if (!scores || typeof scores !== 'object' || Array.isArray(scores)) return null;
    if (Object.keys(scores).some(k => !criteria.includes(k) || !(scores[k] === null || isScore(scores[k])))) return null;
    return { body, overallScore: input.overallScore, scores: criteria.map(key => scores[key] ?? null) };
}

export function createReviewPublisher(db) {
    return async (authId, gameId, review) => {
        const { rows } = await db.query(
            `SELECT review_private.publish_review($1::uuid,$2::uuid,$3::text,$4::smallint,
                  $5::smallint,$6::smallint,$7::smallint,$8::smallint,$9::smallint) AS id`,
            [authId, gameId, review.body, review.overallScore, ...review.scores],
        );
        return rows[0].id;
    };
}
export function createReviewOwnerActions(db) {
    return {
        async get(authId, gameId) {
            const result = await db.query('SELECT review_private.get_own_review($1::uuid,$2::uuid) AS review', [authId, gameId]);
            return result.rows[0].review;
        },
        async edit(authId, gameId, input) {
            const result = await db.query(
                `SELECT review_private.edit_own_review($1::uuid,$2::uuid,$3::text,$4::smallint,
                    $5::smallint,$6::smallint,$7::smallint,$8::smallint,$9::smallint) AS id`,
                [authId, gameId, input.body, input.overallScore, ...input.scores],
            );
            return result.rows[0].id;
        },
        async remove(authId, gameId) {
            await db.query('SELECT review_private.delete_own_review($1::uuid,$2::uuid)', [authId, gameId]);
        },
    };
}
export function createReviewPublishRouter({ verifyAccessToken, publish, owner }) {
    const router = express.Router({ mergeParams:true });
    const json = express.json({ limit:'64kb' });
    async function authenticate(req, res, next) {
        const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization') ?? '')?.[1];
        if (!token || token.length > 8192) return sendError(res,[401,'unauthenticated','Потрібно увійти в акаунт.']);
        try { req.reviewAuthId = await verifyAccessToken(token); }
        catch { return sendError(res,[503,'auth_unavailable','Не вдалося перевірити сесію.']); }
        if (typeof req.reviewAuthId !== 'string' || !UUID.test(req.reviewAuthId)) return sendError(res,[401,'unauthenticated','Потрібно увійти в акаунт.']);
        if (!UUID.test(req.params.id ?? '')) return sendError(res,[400,'invalid_game','Некоректний ідентифікатор гри.']);
        next();
    }
    const withReview = action => async (req,res,next) => {
        const input=readReviewInput(req.body);
        if (!input) return sendError(res,[400,'invalid_review','Потрібні текст до 5000 символів і загальна оцінка від 0 до 100.']);
        try { await action(req,res,input); } catch (error) { next(error); }
    };
    router.post('/', authenticate, json, withReview(async (req,res,input) => {
        const id = await publish(req.reviewAuthId, req.params.id,input);
        res.status(201).json({ id, gameId:req.params.id });
    }));
    if (owner) {
        router.get('/mine',authenticate,async (req,res)=>{
            res.json({ review:await owner.get(req.reviewAuthId,req.params.id) });
        });
        router.put('/mine',authenticate,json,withReview(async (req,res,input)=>{
            const id=await owner.edit(req.reviewAuthId,req.params.id,input);
            res.json({id,gameId:req.params.id});
        }));
        router.delete('/mine',authenticate,async (req,res)=>{
            await owner.remove(req.reviewAuthId,req.params.id);
            res.json({ deleted:true });
        });
    }
    router.use((error,_req,res,next)=>{
        if (errorBySqlState.has(error.code)) return sendError(res,errorBySqlState.get(error.code));
        if (error.type==='entity.parse.failed'||error.type==='entity.too.large') return sendError(res,[400,'invalid_review','Некоректні дані відгуку.']);
        next(error);
    });
    return router;
}
