import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AccountProvider, useAccount } from './Account.jsx';
import { GameCover, GamePage } from './GamePage.jsx';
import { ReviewForm } from './ReviewForm.jsx';
import { friendlyError, request, safeReturn, validNickname } from './services.js';
import { CatalogFilters, catalogueQuery } from './CatalogFilters.jsx';
import { ProfileAvatar, PublicProfile, ProfileSettings } from './ProfilePages.jsx';
import { StaffPage } from './StaffPage.jsx';

function GameMark({ size = 23 }) {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7.8 7h8.4a4.5 4.5 0 0 1 4.3 3.4l1 4a2.4 2.4 0 0 1-3.8 2.5L15.3 15H8.7l-2.4 1.9a2.4 2.4 0 0 1-3.8-2.5l1-4A4.5 4.5 0 0 1 7.8 7Z"/><path d="M7 9.8v3.4m-1.7-1.7h3.4m6.8-.3h.1m2.1 1.3h.1"/></svg>;
}
function Header() {
    const account = useAccount();
    const where = useLocation();
    const to = useNavigate();
    const [query, setQuery] = useState('');
    const [menu, setMenu] = useState(false);
    const [confirmLogout, setConfirmLogout] = useState(false);
    const menuAnchor=useRef(null);
    const avatarButton=useRef(null);
    const cancelLogout=useRef(null);
    const logoutButton=useRef(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        setMenu(false);
        setConfirmLogout(false);
        setQuery(new URLSearchParams(where.search).get('q') ?? '');
    }, [where.pathname, where.search]);
    useEffect(()=>{
        if(!menu)return;
        const closeOutside=event=>{
            if(menuAnchor.current?.contains(event.target))return;
            setMenu(false);
            setConfirmLogout(false);
        };
        document.addEventListener('pointerdown',closeOutside);
        return ()=>document.removeEventListener('pointerdown',closeOutside);
    },[menu]);
    useEffect(()=>{
        if(confirmLogout)cancelLogout.current?.focus();
    },[confirmLogout]);
    function cancelConfirmation(){
        setConfirmLogout(false);
        requestAnimationFrame(()=>logoutButton.current?.focus());
    }
    function escapeMenu(event){
        if(event.key!=='Escape'||!menu||busy)return;
        event.preventDefault();
        if(confirmLogout)cancelConfirmation();
        else {setMenu(false);avatarButton.current?.focus();}
    }

    async function logout() {
        setError('');
        setBusy(true);
        try { await account.signOut(); setMenu(false); setConfirmLogout(false); to('/'); }
        catch (err) { setError(friendlyError(err)); }
        finally { setBusy(false); }
    }
    function search(event) {
        event.preventDefault();
        to(query.trim() ? '/?' + new URLSearchParams({ q: query.trim() }) : '/');
    }
    return <header className="topbar">
        <div className="shell topbar-inner">
            <Link className="brand" to="/" aria-label="PlayMarks: головна"><span className="brand-icon"><GameMark /></span><span>PlayMarks</span></Link>
            <form className="search-form" role="search" onSubmit={search}>
                <label className="visually-hidden" htmlFor="header-search">Пошук ігор</label>
                <input id="header-search" type="search" maxLength="160" placeholder="Знайти гру" value={query} onChange={e => setQuery(e.target.value)} />
                <button type="submit" className="plain-icon" aria-label="Шукати"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg></button>
            </form>
            <nav aria-label="Акаунт" className="account-nav">
                {!account.token && account.status !== 'loading' && <>
                    <Link className="btn btn-quiet" to="/login" state={{ from: safeReturn(where.pathname + where.search) }}>Увійти</Link>
                    <Link className="btn btn-accent" to="/register" state={{ from: safeReturn(where.pathname + where.search) }}>Реєстрація</Link>
                </>}
                {account.token && <div className="avatar-wrap" ref={menuAnchor} onKeyDown={escapeMenu}>
                    <button type="button" className="avatar-button" ref={avatarButton} onClick={() => {setMenu(open => !open);setConfirmLogout(false);}} aria-expanded={menu} aria-controls="account-menu" aria-label="Меню акаунта">
                        <ProfileAvatar path={account.profile?.blocked?null:account.profile?.avatarPath} nickname={account.profile?.blocked?'×':account.profile?.nickname??'○'} />
                    </button>
                    {menu && <div id="account-menu" className="account-menu">
                        <div className="menu-name">{account.profile?.nickname ?? 'Мій акаунт'}</div>
                        {account.status === 'incomplete' && <Link className="account-action" to="/complete-profile">Завершити реєстрацію</Link>}
                        {account.status === 'expired' && <Link className="account-action" to="/login">Увійти знову</Link>}
                        {account.status === 'ready' && <>
                            <Link className="account-action" to={'/profiles/'+account.profile.id}>Мій профіль</Link>
                            <Link className="account-action" to="/settings">Налаштування</Link>
                            {!account.profile.blocked && ['moderator','admin'].includes(account.profile.role) && <Link className="account-action" to="/staff">Панель керування</Link>}
                        </>}
                        {account.profile?.blocked && <div className="menu-note">Акаунт заблоковано. Каталог доступний.</div>}
                        {!confirmLogout ? <button className="account-action account-logout" ref={logoutButton} type="button" onClick={()=>setConfirmLogout(true)}>Вийти</button>
                            : <div className="logout-confirm" role="group" aria-label="Підтвердження виходу">
                                <p>Вийти з акаунта?</p>
                                <div className="logout-actions">
                                    <button className="btn btn-quiet" type="button" ref={cancelLogout} disabled={busy} onClick={cancelConfirmation}>Скасувати</button>
                                    <button className="btn btn-danger" type="button" disabled={busy} onClick={logout}>{busy?'Виходимо…':'Так, вийти'}</button>
                                </div>
                            </div>}
                    </div>}
                </div>}
            </nav>
        </div>
        {error && <div className="shell"><div className="notice error" role="alert">{error}</div></div>}
    </header>;
}

function Footer() {
    return <footer className="footer"><div className="shell footer-inner"><Link className="brand" to="/"><span className="brand-icon"><GameMark size={18} /></span>PlayMarks</Link><span>Навчальний проєкт · © {new Date().getFullYear()}</span></div></footer>;
}

function FormShell({ caption, title, lead, children }) {
    return <div className="shell access-layout">
        <aside className="access-side">
            <span className="eyebrow"><span /> АКАУНТ</span>
            <span className="poster-icon"><GameMark size={54} /></span>
            <p className="poster-title">Твоя думка про гру має значення.</p>
            <p className="poster-copy">Порівнюй оцінки, знаходь нові ігри й ділись тим, що спрацювало для тебе.</p>
            <Link to="/" className="poster-link">← До каталогу</Link>
        </aside>
        <section className="auth-card">
            <p className="eyebrow form-kicker">{caption}</p>
            <h1>{title}</h1>
            <p className="lead-copy">{lead}</p>
            {children}
        </section>
    </div>;
}

function AuthField({ id, label, hint, ...props }) {
    return <div className="auth-field">
        <label htmlFor={id} className="form-label">{label}</label>
        <input id={id} name={id} className="form-control" aria-describedby={hint ? id + '-hint' : undefined} {...props} />
        {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>;
}

function Credentials({ register }) {
    const account = useAccount();
    const location = useLocation();
    const go = useNavigate();
    const target = safeReturn(location.state?.from);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [nick, setNick] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const checking = account.status === 'loading';
    const profileUnavailable = account.status === 'unavailable';
    if (!busy && account.status === 'ready') return <Navigate replace to={target} />;
    if (!busy && account.status === 'incomplete') return <Navigate replace to="/complete-profile" state={{ from: target }} />;

    async function submit(event) {
        event.preventDefault();
        if (busy || checking || profileUnavailable || !account.configured) return;
        setError('');
        if (register && !validNickname(nick)) { setError('Нік має містити від 3 до 24 символів.'); return; }
        setBusy(true);
        try {
            const session = await account.enter(email.trim(), password, register);
            if (!session?.access_token) {
                setError('Сесію не отримано. Спробуй увійти з цими даними.');
                return;
            }
            if (register) {
                try {
                    await account.complete(nick.trim(), session.access_token);
                    go(target, { replace: true });
                } catch (err) {
                    go('/complete-profile', { replace: true, state: { from: target, initialNick: nick, error: friendlyError(err) } });
                }
            }
        } catch (err) { setError(friendlyError(err)); }
        finally { setBusy(false); }
    }
    return <FormShell caption={register ? 'НОВИЙ ПРОФІЛЬ' : 'ТВІЙ ПРОФІЛЬ'} title={register ? 'Створити акаунт' : 'Увійти'}
        lead={register ? 'Зареєструйся, щоб писати відгуки від свого імені.' : 'Повернись до свого профілю та каталогу ігор.'}>
        {!account.configured && <div className="notice" role="status">Вхід недоступний: не налаштовано Supabase.</div>}
        {profileUnavailable ? <div className="notice error" role="alert">Не вдалося завантажити профіль. <button type="button" className="btn btn-quiet" onClick={account.reload}>Спробувати знову</button></div> :
        <form className="auth-form" onSubmit={submit} aria-busy={busy || checking}>
            {register && <AuthField id="nickname" label="Нікнейм" hint="Від 3 до 24 символів" autoComplete="nickname" value={nick} onChange={e => setNick(e.target.value)} required />}
            <AuthField id="email" label="Email" type="email" placeholder="name@example.com" maxLength="254" autoComplete={register ? 'email' : 'username'} value={email} onChange={e => setEmail(e.target.value)} required />
            <AuthField id="password" label="Пароль" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : undefined}
                maxLength="128" hint={register ? 'Щонайменше 6 символів' : undefined} value={password} onChange={e => setPassword(e.target.value)} required />
            {error && <div className="notice error" role="alert">{error}</div>}
            <button className="btn btn-accent submit" type="submit" disabled={busy || checking || !account.configured}>{busy || checking ? (register ? 'Зачекай…' : 'Входимо…') : register ? 'Створити акаунт' : 'Увійти'}</button>
        </form>}
        <p className="account-switch">{register ? 'Вже є акаунт?' : 'Ще немає акаунта?'} <Link state={{ from: target }} to={register ? '/login' : '/register'}>{register ? 'Увійти' : 'Зареєструватися'}</Link></p>
    </FormShell>;
}

function CompleteProfile() {
    const account = useAccount();
    const location = useLocation();
    const go = useNavigate();
    const target = safeReturn(location.state?.from);
    const [nick, setNick] = useState(location.state?.initialNick ?? '');
    const suggestedNick = location.state?.initialNick;
    const suggestedError = location.state?.error;
    const [error, setError] = useState(location.state?.error ?? '');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (suggestedNick !== undefined) setNick(suggestedNick);
        if (suggestedError) setError(suggestedError);
    }, [suggestedNick, suggestedError]);
    if (account.status === 'guest' || account.status === 'expired') return <Navigate to="/login" replace state={{ from: target }} />;
    if (account.status === 'ready') return <Navigate to={target} replace />;
    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        setError('');
        if (!validNickname(nick)) { setError('Нік має містити від 3 до 24 символів.'); return; }
        setBusy(true);
        try { await account.complete(nick.trim()); go(target, { replace: true }); }
        catch (err) { setError(friendlyError(err)); }
        finally { setBusy(false); }
    }
    if (account.status !== 'incomplete') return <FormShell caption="ТВІЙ ПРОФІЛЬ" title="Перевірка профілю" lead="Перевіряємо дані акаунта.">
        {account.status === 'unavailable'
            ? <div className="notice error" role="alert">Не вдалося завантажити профіль. <button type="button" className="btn btn-quiet" onClick={account.reload}>Спробувати знову</button></div>
            : <p className="notice" role="status">Зачекай…</p>}
    </FormShell>;
    return <FormShell caption="ОСТАННІЙ КРОК" title="Завершити реєстрацію" lead="Акаунт уже є. Вибери нік, який інші бачитимуть біля твоїх відгуків.">
        <form className="auth-form" onSubmit={submit} aria-busy={busy}>
                <AuthField id="profile-nick" label="Нікнейм" hint="Від 3 до 24 символів" autoComplete="nickname" value={nick} onChange={e => setNick(e.target.value)} required />
                {error && <div className="notice error" role="alert">{error}</div>}
                <button className="btn btn-accent submit" type="submit" disabled={busy}>{busy ? 'Зберігаємо…' : 'Зберегти нік'}</button>
        </form>
    </FormShell>;
}

function GameCard({ game }) {
    return <article className="game-card">
        <Link className="game-card-link" to={'/games/' + game.id}>
            <GameCover path={game.coverPath} title={game.title} lazy />
            <div className="game-info"><p className="card-year">{game.releaseYear}</p><h2>{game.title}</h2>
            <p>{game.genres.map(item => item.name).join(' · ')}</p>
            <span className="game-score">{game.rating.average === null ? 'Ще немає рейтингу' : game.rating.average + '/100'}</span></div>
        </Link>
    </article>;
}

function Catalog() {
    const account = useAccount();
    const [parameters, setParameters] = useSearchParams();
    const apiQuery=catalogueQuery(parameters).toString();
    const q = (parameters.get('q') ?? '').slice(0, 160);
    const page = /^[1-9]\d{0,5}$/.test(parameters.get('page') ?? '') ? parameters.get('page') : '1';
    const [view, setView] = useState({ phase: 'loading' });
    const [reload, setReload] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setView({ phase: 'loading' });
        request('/api/games?' + apiQuery, { signal: controller.signal }).then(
            data => { if (!controller.signal.aborted) setView({ phase: 'ready', data }); },
            () => { if (!controller.signal.aborted) setView({ phase: 'unavailable' }); },
        );
        return () => controller.abort();
    }, [apiQuery, reload]);
    const games = view.data?.items ?? [];
    function paginate(value) {
        const next=catalogueQuery(parameters);
        if(Number(value)>1)next.set('page',String(value));else next.delete('page');
        setParameters(next);
    }
    return <div className="shell catalog">
        <div className="catalog-intro">
            <p className="eyebrow"><span /> КАТАЛОГ</p>
            <h1>Ігри та відгуки</h1>
            <p className="lead-copy">Знаходь ігри й дивись, як їх оцінили інші гравці.</p>
        </div>
        {account.status === 'incomplete' && <div className="notice">Щоб користуватися своїм профілем, <Link to="/complete-profile">заверши реєстрацію</Link>.</div>}
        <CatalogFilters params={parameters} update={setParameters} />
        {q && <p className="search-summary">Пошук: <strong>{q}</strong> <Link to="/">Скинути</Link></p>}
        {view.phase === 'loading' && <div className="empty-state" role="status">Завантажуємо ігри…</div>}
        {view.phase === 'unavailable' && <div className="empty-state" role="alert"><h2>Не вдалося завантажити каталог</h2><button className="btn btn-quiet" onClick={() => setReload(value => value + 1)}>Спробувати знову</button></div>}
        {view.phase === 'ready' && (games.length ? <div className="game-grid">{games.map(game => <GameCard key={game.id} game={game} />)}</div>
            : <div className="empty-state"><span className="empty-icon"><GameMark size={34} /></span><h2>{q ? 'Нічого не знайдено' : view.data.total ? 'На цій сторінці немає ігор' : 'У каталозі поки немає ігор'}</h2><p>{q ? 'Спробуй скоротити пошуковий запит.' : 'Ігри з’являться тут після додавання до каталогу.'}</p></div>)}
        {view.phase === 'ready' && view.data.totalPages > 1 && <nav className="pagination-nav" aria-label="Сторінки каталогу"><button className="btn btn-quiet" disabled={Number(page) <= 1} onClick={() => paginate(Number(page) - 1)}>Назад</button><span>{page} / {view.data.totalPages}</span><button className="btn btn-quiet" disabled={Number(page) >= view.data.totalPages} onClick={() => paginate(Number(page) + 1)}>Далі</button></nav>}
    </div>;
}

function ReviewRoute({ editing=false }) {
    const { id } = useParams();
    return <ReviewForm key={id + (editing ? '-edit' : '-new')} editing={editing} />;
}

export function App() {
    return <AccountProvider>
        <a className="skip-link" href="#content">До вмісту</a>
        <Header />
        <main id="content" className="site-main">
            <Routes>
                <Route path="/" element={<Catalog />} />
                <Route path="/games/:id" element={<GamePage />} />
                <Route path="/games/:id/review/new" element={<ReviewRoute />} />
                <Route path="/games/:id/review/edit" element={<ReviewRoute editing />} />
                <Route path="/profiles/:id" element={<PublicProfile />} />
                <Route path="/settings" element={<ProfileSettings />} />
                <Route path="/staff" element={<StaffPage />} />
                <Route path="/login" element={<Credentials key="login" register={false} />} />
                <Route path="/register" element={<Credentials key="register" register />} />
                <Route path="/complete-profile" element={<CompleteProfile />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </main>
        <Footer />
    </AccountProvider>;
}
