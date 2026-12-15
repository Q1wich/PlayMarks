import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAccount } from './Account.jsx';
import { friendlyError, request } from './services.js';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const criteria = {
    story: 'Сюжет', gameplay: 'Геймплей', graphics: 'Графіка',
    technical: 'Технічний стан', atmosphere: 'Атмосфера й художня подача',
};
const errors = {
    review_pending: 'Відгук на перевірці не можна редагувати.',
    own_review_not_found: 'Твій відгук не знайдено або вже видалено.',
    review_exists: 'Ти вже маєш відгук для цієї гри. Другий опублікувати не можна.',
    account_blocked: 'Заблокований акаунт не може публікувати відгуки.',
    game_archived: 'До архівної гри не можна додати відгук.',
    invalid_review: 'Перевір текст і бали: текст до 5000 символів, бали від 0 до 100.',
};
const cleanScore = value => /^(?:0|[1-9]\d?|100)$/.test(value.trim());
function ScoreInput({ id, label, value, onChange, required = false, hint }) {
    return <div className="review-field">
        <label htmlFor={id} className="form-label">{label}</label>
        {hint && <small id={id + '-help'}>{hint}</small>}
        <div className="score-input">
            <input id={id} type="number" inputMode="numeric" min="0" max="100" step="1" required={required}
                aria-describedby={hint ? id + '-help' : undefined} placeholder="—" value={value} onChange={e => onChange(e.target.value)} className="form-control" />
            <span aria-hidden="true">/ 100</span>
        </div>
    </div>;
}

export function ReviewForm({ editing=false }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const account = useAccount();
    const gameRoute = '/games/' + id;
    const returnTo = gameRoute + (editing ? '/review/edit' : '/review/new');
    const [state, setState] = useState({ id, status: 'loading' });
    const [overall, setOverall] = useState('');
    const [scores, setScores] = useState({});
    const [body, setBody] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const length = [...body].length;
    const ownerId=account.profile?.id;
    const [draftStatus,setDraftStatus]=useState('loading');
    const [reposting,setReposting]=useState(false);
    const [staysHidden,setStaysHidden]=useState(false);
    const [draftRetry,setDraftRetry]=useState(0);
    useEffect(() => {
        if (!UUID.test(id ?? '')) return;
        const abort = new AbortController();
        request('/api/games/' + id, { signal: abort.signal }).then(
            game => { if (!abort.signal.aborted) setState({ id, status: 'ready', game }); },
            err => { if (!abort.signal.aborted) setState({ id, status: err.status === 404 ? 'missing' : 'failed' }); },
        );
        return () => abort.abort();
    }, [id]);
    useEffect(() => {
        if (!ownerId || !account.token || !UUID.test(id ?? '')) return;
        const controller = new AbortController();
        setDraftStatus('loading');
        request('/api/games/' + id + '/reviews/mine', {token:account.token,signal:controller.signal}).then(
            data => {
                if (controller.signal.aborted) return;
                const own=data.review;
                if (!editing) {
                    setReposting(Boolean(own?.deleted));
                    setStaysHidden(Boolean(own?.deleted && own.moderationState !== 'visible'));
                    setDraftStatus(own && !own.deleted ? 'exists' : 'ready');
                    return;
                }
                if (!own || own.deleted) { setDraftStatus('missing'); return; }
                if (!own.canEdit) { setDraftStatus(own.moderationState==='pending_review' ? 'pending' : 'locked'); return; }
                setBody(own.body);
                setOverall(String(own.overallScore));
                setScores(Object.fromEntries(Object.entries(own.scores).map(([key,value])=>[key,value===null?'':String(value)])));
                setDraftStatus('ready');
            },
            () => { if (!controller.signal.aborted) setDraftStatus('failed'); },
        );
        return () => controller.abort();
    // A token refresh must not replace edits already typed for the same profile.
    }, [editing, id, ownerId, draftRetry]);

    if (!UUID.test(id ?? '')) return <Navigate to="/" replace />;
    if (account.status === 'guest' || account.status === 'expired') return <Navigate to="/login" replace state={{ from: returnTo }} />;
    if (account.status === 'incomplete') return <Navigate to="/complete-profile" replace state={{ from: returnTo }} />;
    const game = state.id === id ? state.game : null;

    async function submit(event) {
        event.preventDefault();
        if (busy || account.status !== 'ready' || !game || game.archived || account.profile.blocked || draftStatus !== 'ready') return;
        setError('');
        if (!cleanScore(overall) || !body.trim() || length > 5000 || Object.values(scores).some(value => value !== '' && !cleanScore(value))) {
            setError('Введи текст до 5000 символів і загальний бал від 0 до 100.'); return;
        }
        setBusy(true);
        try {
            const optional = Object.fromEntries(Object.entries(scores).filter(([, value]) => value !== '')
                .map(([name,value]) => [name,Number(value)]));
            await request('/api/games/' + id + '/reviews' + (editing ? '/mine' : ''), { token: account.token, method: editing ? 'PUT' : 'POST',
                payload: { body: body.trim(), overallScore: Number(overall), scores: optional } });
            navigate(gameRoute + '#reviews', { replace: true, state: editing || staysHidden ? { reviewEdited:true } : { reviewPublished:true } });
        } catch (err) {
            setError(Object.hasOwn(errors, err.code) ? errors[err.code] : friendlyError(err));
        } finally { setBusy(false); }
    }

    return <div className="shell review-editor">
        <Link className="back-link" to={gameRoute}>← До сторінки гри</Link>
        <p className="eyebrow"><span /> ТВІЙ ВІДГУК</p>
        <h1>{editing ? 'Редагувати відгук' : reposting ? 'Написати відгук заново' : 'Залишити відгук'}</h1>
        {game && <p className="review-game-title">{game.title}</p>}
        {state.status === 'missing' && <p className="notice error" role="alert">Гру не знайдено.</p>}
        {state.status === 'failed' && <p className="notice error" role="alert">Не вдалося завантажити гру.</p>}
        {account.status === 'unavailable' && <div className="notice error" role="alert">Не вдалося перевірити профіль. <button className="btn btn-quiet" onClick={account.reload}>Спробувати знову</button></div>}
        {(account.status === 'loading' || state.id !== id || state.status === 'loading') && <p className="notice" role="status">Завантажуємо…</p>}
        {game?.archived && <p className="notice" role="status">{errors.game_archived}</p>}
        {account.profile?.blocked && <p className="notice" role="status">{errors.account_blocked}</p>}
        {account.status === 'ready' && draftStatus === 'loading' && <p className="notice" role="status">Завантажуємо відгук…</p>}
        {editing && draftStatus === 'missing' && <p className="notice error" role="alert">Твій відгук не знайдено або вже видалено.</p>}
        {editing && draftStatus === 'pending' && <p className="notice" role="status">Відгук на перевірці не можна редагувати.</p>}
        {editing && draftStatus === 'locked' && <p className="notice" role="status">Редагування цього відгуку недоступне.</p>}
        {draftStatus === 'failed' && <div className="notice error" role="alert">Не вдалося перевірити твій відгук. <button type="button" className="btn btn-quiet" onClick={()=>setDraftRetry(i=>i+1)}>Спробувати знову</button></div>}

        {draftStatus === 'exists' && <p className="notice" role="status">Ти вже маєш відгук для цієї гри. <Link to={gameRoute+'#reviews'}>До свого відгуку</Link></p>}
        {staysHidden && draftStatus === 'ready' && <p className="notice" role="status">Новий текст залишиться прихованим до перевірки модератором.</p>}
        {game && account.status === 'ready' && !game.archived && !account.profile.blocked && draftStatus === 'ready' && <form className="review-form" onSubmit={submit} aria-busy={busy}>
            <ScoreInput id="review-overall" label="Загальна оцінка" value={overall} onChange={setOverall} required />
            <div className="review-field body-field">
                <label htmlFor="review-body" className="form-label">Текст відгуку</label>
                <textarea id="review-body" className="form-control" rows="6" required value={body} onChange={e => setBody(e.target.value)} aria-describedby="review-char-count"
                    placeholder="Що тобі сподобалось у грі, а що ні?" />
                <small id="review-char-count" className={length > 5000 ? 'too-long' : undefined}>{length} / 5000</small>
            </div>
            <fieldset className="review-criteria">
                <legend>Оцінки за критеріями <span>необов’язково</span></legend>
                <div className="review-criteria-grid">{Object.entries(criteria).map(([key, label]) =>
                    <ScoreInput key={key} id={'review-' + key} label={label} value={scores[key] ?? ''}
                        hint={key === 'atmosphere' ? 'Артстиль, музика та звукове оформлення.' : undefined}
                        onChange={value => setScores(prev => ({ ...prev, [key]: value }))} />)}
                </div>
            </fieldset>
            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="review-editor-actions">
                <button className="btn btn-accent" type="submit" disabled={busy || length > 5000}>{busy ? 'Зберігаємо…' : editing ? 'Зберегти зміни' : staysHidden ? 'Зберегти відгук' : 'Опублікувати відгук'}</button>
                <Link className="btn btn-quiet" to={gameRoute}>Скасувати</Link>
            </div>
        </form>}
    </div>;
}
