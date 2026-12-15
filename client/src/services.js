export class ApiError extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
        this.code = code;
    }
}

export async function request(path, { token, nickname, payload = nickname === undefined ? undefined : { nickname }, method = payload === undefined ? 'GET' : 'POST', signal, fetcher = fetch } = {}) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetcher(path, {
        method, headers, signal,
        body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) throw new ApiError(response.status, body?.error?.code ?? 'unavailable');
    return body;
}

export function validNickname(input) {
    const nick = input.trim();
    return [...nick].length >= 3 && [...nick].length <= 24 && !/[\p{Cc}\p{Cf}]/u.test(nick);
}

export function assetUrl(path) {
    if (typeof path!=='string') return null;
    if (/^(?:avatars|catalog\/uploads)\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/i.test(path)) {
        const url=import.meta.env?.VITE_SUPABASE_URL;
        return /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url??'') ?
            url.replace(/\/$/,'')+'/storage/v1/object/public/playmarks-media/'+path : null;
    }
    return /^catalog\/[a-z0-9-]+\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/i.test(path)?'/media/'+path:null;
}
export function safeReturn(candidate) {
    if (typeof candidate==='string' && /^\/(?:settings|staff|profiles\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(candidate)) return candidate;
    if (typeof candidate !== 'string'
        || !/^\/(?:games\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}(?:\/review\/(?:new|edit))?)?(?:\?[^\\\r\n#]*)?$/i.test(candidate)) return '/';
    return candidate;
}

export function friendlyError(error) {
    const messages = {
        invalid_credentials: 'Неправильний email або пароль.',
        email_not_confirmed: 'Вхід для цього акаунта потребує підтвердження email.',
        user_already_exists: 'Акаунт із таким email уже є. Спробуй увійти.',
        email_exists: 'Акаунт із таким email уже є. Спробуй увійти.',
        email_address_invalid: 'Перевір адресу електронної пошти.',
        weak_password: 'Пароль не відповідає вимогам. Спробуй довший пароль.',
        over_request_rate_limit: 'Забагато спроб. Зачекай трохи й спробуй знову.',
        nickname_taken: 'Такий нік уже зайнятий. Вибери інший.',
        invalid_nickname: 'Нік має містити від 3 до 24 символів.',
        unauthenticated: 'Сесія завершилась. Увійди ще раз.',
        auth_unavailable: 'Сервіс входу тимчасово недоступний.',
    };
    return Object.hasOwn(messages, error?.code) ? messages[error.code] : 'Не вдалося виконати запит. Спробуй ще раз.';
}

export function filledReviewScores(scores, labels) {
    return Object.entries(labels).flatMap(([key, label]) => {
        const value = scores?.[key];
        return Number.isInteger(value) && value >= 0 && value <= 100 ? [{ key, label, value }] : [];
    });
}
