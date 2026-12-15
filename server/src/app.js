import express from 'express';
import { createReviewPublishRouter } from './review-publish.js';
import { createProfileRouter } from './profile.js';
import { createCatalog } from './catalog.js';

const CATALOG_SIZE = 12;
const REVIEW_SIZE = 10;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const CATALOG_PARAMS = new Set(['q', 'genre', 'platform', 'year', 'sort', 'page']);

class HttpError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

function invalid(name) {
    throw new HttpError(400, 'invalid_parameter', 'Некоректний параметр: ' + name);
}

function allowOnly(query, permitted) {
    for (const name of Object.keys(query)) {
        if (!permitted.has(name)) invalid(name);
    }
}

function single(query, name, defaultValue) {
    const value = query[name];
    if (value === undefined) return defaultValue;
    if (typeof value !== 'string') invalid(name);
    return value;
}

function positiveInteger(value, name, max) {
    if (!/^[1-9]\d*$/.test(value)) invalid(name);
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number > max) invalid(name);
    return number;
}

function uuid(value, name) {
    if (typeof value !== 'string' || !UUID.test(value)) invalid(name);
    return value.toLowerCase();
}

function uuidList(query, name) {
    const value = query[name];
    if (value === undefined) return [];
    const list = Array.isArray(value) ? value : [value];
    if (list.length > 50) invalid(name);
    return [...new Set(list.map(id => uuid(id, name)))];
}

function catalogFilters(query) {
    allowOnly(query, CATALOG_PARAMS);
    const q = single(query, 'q', '').trim();
    if (q.length > 160 || q.includes('\0')) invalid('q');
    const sort = single(query, 'sort', 'name');
    if (!['name', 'year', 'rating'].includes(sort)) invalid('sort');
    const year = single(query, 'year');
    return {
        q,
        genreIds: uuidList(query, 'genre'),
        platformIds: uuidList(query, 'platform'),
        year: year === undefined ? null : positiveInteger(year, 'year', 32767),
        sort,
        page: positiveInteger(single(query, 'page', '1'), 'page', 1_000_000),
    };
}

function paginated(items, page, pageSize, total) {
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}

function gameNotFound() {
    throw new HttpError(404, 'game_not_found', 'Гру не знайдено.');
}

export function createApp(db, { logger = console, profile = null, reviewPublication = null, featureRouters = [] } = {}) {
    const catalog = createCatalog(db);
    const app = express();
    app.disable('x-powered-by');
    app.set('query parser', 'simple');
    app.use('/api', (req, res, next) => {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Cache-Control', 'no-store');
        next();
    });

    if (profile) app.use('/api/profile', createProfileRouter(profile));
    for (const router of featureRouters) app.use('/api', router);

    if (reviewPublication) app.use('/api/games/:id/reviews', createReviewPublishRouter(reviewPublication));

    app.get('/api/games', async (req, res) => {
        const filters = catalogFilters(req.query);
        const { items, total } = await catalog.listGames(filters, CATALOG_SIZE);
        res.json(paginated(items, filters.page, CATALOG_SIZE, total));
    });

    app.get('/api/catalog/filters', async (req, res) => {
        allowOnly(req.query, new Set());
        res.json(await catalog.getFilters());
    });

    app.get('/api/games/:id/reviews', async (req, res) => {
        const id = uuid(req.params.id, 'id');
        allowOnly(req.query, new Set(['page']));
        const page = positiveInteger(single(req.query, 'page', '1'), 'page', 1_000_000);
        const list = await catalog.getReviews(id, page, REVIEW_SIZE);
        if (!list) gameNotFound();
        res.json(paginated(list.items, page, REVIEW_SIZE, list.total));
    });

    app.get('/api/games/:id', async (req, res) => {
        const id = uuid(req.params.id, 'id');
        allowOnly(req.query, new Set());
        const game = await catalog.getGame(id);
        if (!game) gameNotFound();
        res.json(game);
    });

    app.use((req, res) => res.status(404).json({
        error: { code: 'route_not_found', message: 'Маршрут не знайдено.' },
    }));

    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error instanceof HttpError) {
            return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        }
        if (error instanceof URIError && error.status === 400) {
            return res.status(400).json({ error: { code: 'invalid_url', message: 'Некоректна адреса запиту.' } });
        }
        logger.error(error);
        return res.status(500).json({ error: { code: 'internal_error', message: 'Внутрішня помилка сервера.' } });
    });

    return app;
}
