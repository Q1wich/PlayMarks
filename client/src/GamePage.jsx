import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAccount } from './Account.jsx';
import { assetUrl, filledReviewScores, friendlyError, request } from './services.js';
import { ReportButton } from './ReportButton.jsx';
import { youtubeEmbed } from './youtube.js';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const criteria = {
    story: 'Сюжет', gameplay: 'Геймплей', graphics: 'Графіка',
    technical: 'Технічний стан', atmosphere: 'Атмосфера й художня подача',
};
const storeNames = { steam:'Steam', epic:'Epic Games Store', gog:'GOG', playstation:'PlayStation Store', xbox:'Xbox', nintendo:'Nintendo eShop', app_store:'App Store', google_play:'Google Play', official:'Офіційний сайт' };
export function mediaAsset(path) {
    return path?.startsWith?.('catalog/') ? assetUrl(path) : null;
}
function safeWebLink(value) {
    try { const link = new URL(value); return link.protocol === 'https:' && !link.username && !link.password ? link.href : null; }
    catch { return null; }
}
export function GameCover({ path, title, lazy = false }) {
    const [broken, setBroken] = useState(false);
    const src = mediaAsset(path);
    useEffect(() => setBroken(false), [src]);
    return src && !broken
        ? <img className="game-cover" src={src} alt={'Обкладинка ' + title} width="460" height="215" loading={lazy ? 'lazy' : 'eager'} onError={() => setBroken(true)} />
        : <div className="game-cover-placeholder" role="img" aria-label={'Обкладинка відсутня: ' + title}><span aria-hidden="true">▧</span></div>;
}

function RatingPanel({ game }) {
    const { count, average } = game.rating;
    return <aside className="rating-panel" aria-label="Рейтинг гри">
        <p className="eyebrow">ОЦІНКА ГРАВЦІВ</p>
        {average === null
            ? <><h2>Ще немає рейтингу</h2><p className="muted">{count} із 5 оцінок. Середній бал з’явиться після п’ятої.</p></>
            : <><h2 className="big-score">{average}<span>/100</span></h2><p className="muted">Оцінок: {count}</p></>}
        <dl className="criteria-list">
            {Object.entries(criteria).map(([key, label]) => {
                const score = game.criteria[key];
                return <div className="criterion" key={key}>
                    <dt>{label}{key === 'atmosphere' && <small>Артстиль, музика та звукове оформлення.</small>}</dt>
                    <dd>{score.average === null ? <span className="muted" title={'Оцінок: ' + score.count}>—</span>
                        : <><meter min="0" max="100" value={score.average} aria-label={label} /><span>{score.average}/100</span></>}</dd>
                </div>;
            })}
        </dl>
    </aside>;
}
function GameDetails({ game }) {
    if (!game.developer && !game.publisher && !game.platforms.length) return null;
    return <aside className="game-details" aria-labelledby="game-details-title">
        <h2 id="game-details-title">Деталі гри</h2>
        {(game.developer || game.publisher) && <dl className="game-credits">
            {game.developer && <div><dt>Розробник</dt><dd>{game.developer}</dd></div>}
            {game.publisher && <div><dt>Видавець</dt><dd>{game.publisher}</dd></div>}
        </dl>}
        {game.platforms.length > 0 && <div className="detail-platforms">
            <h3>Платформи</h3>
            <ul className="platform-list">{game.platforms.map(platform => <li key={platform.id}>
                <span>{platform.name}</span>
                <div>{platform.stores.map(store => safeWebLink(store.url) && <a key={store.store} href={safeWebLink(store.url)} className="btn btn-quiet" target="_blank" rel="noopener noreferrer">{storeNames[store.store] ?? 'Сторінка гри'} ↗</a>)}</div>
            </li>)}</ul>
        </div>}
    </aside>;
}
function GameMedia({ media, title }) {
    const [activeTrailer, setActiveTrailer] = useState(null);
    const shots = media.filter(item => item.type === 'screenshot' && mediaAsset(item.storagePath));
    const trailers = media.filter(item => item.type === 'trailer' && safeWebLink(item.externalUrl));
    const current = trailers.find(item => item.id === activeTrailer);
    const embed = current && youtubeEmbed(current.externalUrl);

    if (!shots.length && !trailers.length) return null;
    return <section className="game-section" aria-labelledby="game-media">
        <div className="game-media-heading">
            <h2 id="game-media">Зображення та відео</h2>
            <div className="media-actions">
                {trailers.map(item => youtubeEmbed(item.externalUrl)
                    ? <button type="button" className="btn btn-quiet trailer-link" key={item.id}
                        aria-expanded={item.id === activeTrailer}
                        onClick={() => setActiveTrailer(prev => prev === item.id ? null : item.id)}>
                        <span aria-hidden="true">{item.id === activeTrailer ? '▴' : '▶'}</span> {item.id === activeTrailer ? 'Згорнути трейлер' : 'Дивитися трейлер'}
                    </button>
                    : <a className="btn btn-quiet trailer-link" key={item.id} href={safeWebLink(item.externalUrl)}
                        target="_blank" rel="noopener noreferrer">Відкрити трейлер ↗</a>)}
            </div>
        </div>
        {embed && <div className="trailer-panel">
            <div className="trailer-frame">
                <iframe src={embed} title={'Трейлер ' + title} referrerPolicy="strict-origin-when-cross-origin"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            </div>
            <a className="trailer-fallback" href={safeWebLink(current.externalUrl)} target="_blank" rel="noopener noreferrer">Відкрити на YouTube ↗</a>
        </div>}
        {shots.length > 0 && <div className="media-gallery">
            {shots.map((item, index) => <a href={mediaAsset(item.storagePath)} key={item.id} target="_blank" rel="noopener noreferrer" aria-label={`Відкрити скриншот ${index + 1} гри ${title}`}>
                <img alt={`Скриншот ${index + 1} гри ${title}`} src={mediaAsset(item.storagePath)} width="980" height="551" loading="lazy" />
            </a>)}
        </div>}
    </section>;
}
function ReviewScores({ scores }) {
    const filled = filledReviewScores(scores, criteria);
    if (!filled.length) return null;
    return <dl className="review-card-scores" aria-label="Оцінки за критеріями">
        {filled.map(({ key, label, value }) => <div key={key}>
            <dt>{label}</dt><dd>{value}/100</dd>
        </div>)}
    </dl>;
}

function ReviewList({ game, page, onPage, onDeleted, onChanged, notice }) {
    const account = useAccount();
    const [review, setReview] = useState({ status: 'loading' });
    const [mine, setMine] = useState(null);
    const [askLogin, setAskLogin] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [decision,setDecision]=useState(null);
    const [feedback,setFeedback]=useState('');
    const [revision, setRevision]=useState(0);
    const staff=!account.profile?.blocked && ['moderator','admin'].includes(account.profile?.role);
    const path = '/api/games/' + game.id + '/reviews';
    const editPath = '/games/' + game.id + '/review/edit';
    const own = mine?.token && mine.token === account.token ? mine.value : undefined;
    useEffect(() => {
        const controller = new AbortController();
        setReview({ status:'loading' });
        request(path + '?page=' + page,{signal:controller.signal}).then(
            data=>{if(!controller.signal.aborted)setReview({status:'ready',data});},
            ()=>{if(!controller.signal.aborted)setReview({status:'error'});},
        );
        return ()=>controller.abort();
    },[path,page,revision]);
    useEffect(()=>{
        if(!account.token||account.status!=='ready')return;
        const controller=new AbortController();
        const token=account.token;
        request(path+'/mine',{token,signal:controller.signal}).then(
            data=>{if(!controller.signal.aborted)setMine({token,value:data.review});},
            ()=>{if(!controller.signal.aborted)setMine({token,value:undefined,failed:true});},
        );
        return ()=>controller.abort();
    },[path,account.token,account.status,revision]);

    async function remove() {
        if(busy||!own?.canDelete||!account.token)return;
        setBusy(true);setError('');
        try { await request(path+'/mine',{token:account.token,method:'DELETE'}); onDeleted(); }
        catch(err) { setError(friendlyError(err)); }
        finally { setBusy(false); }
    }

    async function moderation(op,id){
        if(busy||!account.token)return;
        setBusy(true);setFeedback('');setError('');
        try{
            if(op==='hide'){
                await request('/api/moderation/reviews/'+id+'/hide',{method:'POST',token:account.token,payload:{}});
                onChanged();
            }else{
                await request('/api/review-moderation/'+id+'/'+op,{method:'POST',token:account.token});
                setFeedback(op==='submit'?'Відгук подано на перевірку.':'Подання відкликано.');
                setRevision(value=>value+1);
            }
            setDecision(null);
        }catch(err){setFeedback(friendlyError(err));}
        finally{setBusy(false);}
    }
    const controls = own && !own.deleted && <div className="review-own-actions">
        {!account.profile?.blocked && !game.archived && own.moderationState==='hidden' &&
            <button type="button" className="btn btn-accent" disabled={busy} onClick={()=>moderation('submit',own.id)}>Подати на перевірку</button>}
        {!account.profile?.blocked && own.moderationState==='pending_review' &&
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>moderation('withdraw',own.id)}>Відкликати подання</button>}
        {own.canEdit && <Link className="btn btn-quiet" to={editPath}>Редагувати</Link>}
        {own.canDelete && !confirmDelete && <button type="button" className="btn btn-quiet review-delete" onClick={()=>setConfirmDelete(true)}>Видалити</button>}
        {confirmDelete && <div className="review-confirm">
            <p>Видалити відгук? Текст і бали буде очищено, відновити їх не можна.</p>
            {error&&<p className="notice error" role="alert">{error}</p>}
            <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>{busy?'Видаляємо…':'Видалити відгук'}</button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>{setConfirmDelete(false);setError('');}}>Скасувати</button>
        </div>}
    </div>;

    const ownOnPage=review.data?.items.some(item=>item.id===own?.id);
    return <section className="game-section" id="reviews" aria-labelledby="game-reviews">
        <div className="review-heading"><h2 id="game-reviews">Відгуки користувачів</h2>
            {!game.archived && account.status==='ready' && !account.profile.blocked && own==null
                && <Link className="btn btn-accent" to={'/games/'+game.id+'/review/new'}>Залишити відгук</Link>}
            {!game.archived && !account.token && account.status!=='loading'
                && <button className="btn btn-accent" onClick={()=>setAskLogin(true)}>Залишити відгук</button>}
        </div>
        {notice && <div className="notice" role="status">{notice}</div>}
        {mine?.token===account.token && mine?.failed && <p className="notice error" role="alert">
            Не вдалося завантажити твій відгук. <button type="button" className="btn btn-quiet" onClick={()=>setRevision(x=>x+1)}>Спробувати знову</button>
        </p>}
        {account.status==='unavailable' && <p className="notice error" role="alert">
            Не вдалося перевірити твій акаунт. <button type="button" className="btn btn-quiet" onClick={account.reload}>Спробувати знову</button>
        </p>}
        {feedback && <div className="notice" role="status">{feedback}</div>}
        {game.archived && <p className="muted">Гра в архіві: нові відгуки недоступні.</p>}
        {!account.token && askLogin && <div className="notice" role="status">Відгуки можуть залишати лише зареєстровані користувачі. <Link to="/login" state={{ from:'/games/'+game.id+'/review/new' }}>Увійти</Link> або <Link to="/register" state={{ from:'/games/'+game.id+'/review/new' }}>зареєструватися</Link>.</div>}
        {account.profile?.blocked && !game.archived && <p className="muted">Заблокований акаунт не може публікувати чи редагувати відгуки.</p>}
        {account.status==='incomplete' && !game.archived && <p className="muted"><Link to="/complete-profile" state={{ from:'/games/'+game.id+'/review/new' }}>Заверши профіль</Link>, щоб залишити відгук.</p>}
        {own?.deleted && <div className="notice">
            <p>Твій попередній відгук видалено.</p>
            {!game.archived && account.status === 'ready' && !account.profile.blocked &&
                <Link className="btn btn-accent" to={'/games/'+game.id+'/review/new'}>Написати відгук заново</Link>}
        </div>}
        {own && !own.deleted && !ownOnPage && review.status!=='loading' && <article className="review-card own-review-card">
            <div className="review-meta"><strong>Твій відгук</strong><span>{own.overallScore}/100</span></div>
            {own.moderationState==='hidden' && <p className="muted">Приховано модератором.</p>}
            {own.moderationState==='pending_review' && <p className="muted">На перевірці. Редагування недоступне.</p>}
            <p>{own.body}</p><ReviewScores scores={own.scores} />{controls}
        </article>}
        {review.status==='loading' && <p className="muted" role="status">Завантажуємо відгуки…</p>}
        {review.status==='error' && <p className="notice error" role="alert">Не вдалося завантажити відгуки.</p>}
        {review.status==='ready' && (review.data.items.length ? <div className="review-list">
            {review.data.items.map(item=><article className="review-card" key={item.id}>
                <div className="review-meta"><div className="review-person">
                    {item.author.avatarPath && assetUrl(item.author.avatarPath) && <img alt="" src={assetUrl(item.author.avatarPath)} loading="lazy"/>}
                    <Link to={'/profiles/'+item.author.id}>{item.author.nickname}</Link>
                </div><span>{item.overallScore}/100</span></div>
                <p>{item.body}</p><ReviewScores scores={item.scores} />
                {item.id===own?.id ? controls : <div className="review-tools">
                    <ReportButton targetType="review" targetId={item.id}/>
                    {staff && (decision===item.id?<><button type="button" className="btn btn-danger" disabled={busy} onClick={()=>moderation('hide',item.id)}>Підтвердити приховування</button><button type="button" className="btn btn-quiet" onClick={()=>setDecision(null)}>Скасувати</button></>
                     :<button type="button" className="btn btn-quiet" onClick={()=>setDecision(item.id)}>Приховати</button>)}
                </div>}
            </article>)}
        </div>:<div className="review-empty">{review.data.total?'На цій сторінці немає відгуків.':'До цієї гри ще немає відгуків.'}</div>)}
        {review.status==='ready' && review.data.totalPages>1 && <nav className="pagination-nav" aria-label="Сторінки відгуків">
            <button type="button" className="btn btn-quiet" disabled={page===1} onClick={()=>onPage(page-1)}>Назад</button>
            <span>{page} / {review.data.totalPages}</span>
            <button type="button" className="btn btn-quiet" disabled={page>=review.data.totalPages} onClick={()=>onPage(page+1)}>Далі</button>
        </nav>}
    </section>;
}

export function GamePage() {
    const { id } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const page = /^[1-9]\d{0,5}$/.test(params.get('reviewsPage') ?? '') ? Number(params.get('reviewsPage')) : 1;
    const [state, setState] = useState({ id, status: 'loading' });
    const [retry, setRetry] = useState(0);
    const [reviewNotice, setReviewNotice] = useState(null);
    useEffect(() => {
        if (!UUID.test(id)) return;
        const controller = new AbortController();
        setState({ id, status: 'loading' });
        request('/api/games/' + id, { signal: controller.signal }).then(
            game => { if (!controller.signal.aborted) setState({ id, status: 'ready', game }); },
            error => { if (!controller.signal.aborted) setState({ id, status: error.status === 404 ? 'missing' : 'error' }); },
        );
        return () => controller.abort();
    }, [id, retry]);
    const status = !UUID.test(id) ? 'missing' : state.id === id ? state.status : 'loading';
    const game = state.game;
    useEffect(() => {
        document.title = status === 'ready' ? game.title + ' · PlayMarks' : 'PlayMarks · Відгуки про ігри';
        return () => { document.title = 'PlayMarks · Відгуки про ігри'; };
    }, [status, game?.title]);
    useEffect(() => {
        if (status === 'ready' && location.hash === '#reviews') document.getElementById('reviews')?.scrollIntoView();
    }, [status, location.hash]);
    useEffect(() => {
        const { reviewPublished, reviewEdited, ...otherState } = location.state ?? {};
        if (!reviewPublished && !reviewEdited) return;
        setReviewNotice({ id, text: reviewEdited ? 'Зміни збережено.' : 'Відгук опубліковано.' });
        // Consume navigation feedback so refreshing or going back cannot replay it.
        navigate({ pathname: location.pathname, search: location.search, hash: location.hash },
            { replace: true, state: Object.keys(otherState).length ? otherState : null });
    }, [id, location, navigate]);
    useEffect(() => {
        if (!reviewNotice) return;
        if (reviewNotice.id !== id) { setReviewNotice(null); return; }
        if (status !== 'ready') return;
        const timeout = window.setTimeout(() => setReviewNotice(null), 3000);
        return () => window.clearTimeout(timeout);
    }, [id, reviewNotice, status]);
    if (status !== 'ready') return <div className="shell game-page"><Link className="back-link" to="/">← До каталогу</Link>
        {status === 'loading' && <p className="notice" role="status">Завантажуємо гру…</p>}
        {status === 'missing' && <h1>Гру не знайдено</h1>}
        {status === 'error' && <div className="notice error" role="alert">Не вдалося завантажити гру. <button className="btn btn-quiet" onClick={() => setRetry(value => value + 1)}>Спробувати знову</button></div>}
    </div>;
    return <article className="shell game-page">
        <Link className="back-link" to="/">← До каталогу</Link>
        {game.archived && <p className="eyebrow">АРХІВНА ГРА</p>}
        <header className="game-page-title">
            <h1>{game.title}</h1>
            <ul className="genre-chips"><li>{game.releaseYear}</li>{game.genres.map(item => <li key={item.id}>{item.name}</li>)}</ul>
        </header>
        <div className="game-hero"><GameCover path={game.coverPath} title={game.title} /><RatingPanel game={game} /></div>
        <div className="game-section game-about-layout">
            <section aria-labelledby="game-about">
                <h2 id="game-about">Про гру</h2><p className="game-description">{game.description}</p>
            </section>
            <GameDetails game={game} />
        </div>
        <GameMedia media={game.media} title={game.title} />
        <ReviewList key={id} game={game} page={page} notice={reviewNotice?.id === id ? reviewNotice.text : null} onPage={next => setParams(next === 1 ? {} : { reviewsPage: next })}
            onChanged={()=>setRetry(value=>value+1)} onDeleted={()=>{setReviewNotice({ id, text: 'Відгук видалено.' });setParams({});setRetry(value=>value+1);}} />
    </article>;
}
