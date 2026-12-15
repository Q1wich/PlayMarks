import React,{useEffect,useState} from 'react';
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {useAccount} from './Account.jsx';
import {assetUrl,friendlyError,request,validNickname} from './services.js';
import {ReportButton} from './ReportButton.jsx';

export function ProfileAvatar({path,nickname,className=''}){
 const [broken,setBroken]=useState(false);
 useEffect(()=>setBroken(false),[path]);
 const safe=typeof path==='string'&&/^avatars\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(?:jpe?g|png|webp)$/i.test(path);
 return safe&&!broken
  ? <img src={assetUrl(path)} alt="" width="56" height="56" className={'rounded-circle object-fit-cover '+className} onError={()=>setBroken(true)}/>
  : <span className={'rounded-circle d-inline-flex align-items-center justify-content-center bg-secondary text-white '+className} style={{width:56,height:56}} aria-hidden="true">{[...(nickname??'?')][0]?.toUpperCase()}</span>;
}
const messages={profile_not_found:'Профіль не знайдено.',account_blocked:'Заблокований акаунт не може редагувати профіль.',
 invalid_avatar:'Обери фото JPEG, PNG або WebP до 2 МБ.',assets_unavailable:'Завантаження зображень тимчасово недоступне.',
 account_cleanup_unavailable:'Видалення акаунта наразі недоступне.'};
const explain=e=>messages[e?.code]??friendlyError(e);

export function PublicProfile(){
 const {id}=useParams();
 const [params,setParams]=useSearchParams();
 const account=useAccount();
 const value=params.get('page')??'1';
 const page=/^[1-9]\d{0,5}$/.test(value)?Number(value):1;
 const [state,setState]=useState({}),[version,setVersion]=useState(0);
 const [resetPart,setResetPart]=useState(null),[reason,setReason]=useState(''),[resetBusy,setResetBusy]=useState(false),[feedback,setFeedback]=useState(null);
 useEffect(()=>{setResetPart(null);setReason('');setFeedback(null);},[id]);
 async function reset(e){
  e.preventDefault();
  if(!resetPart||resetBusy||!account.token)return;
  setResetBusy(true);setFeedback(null);
  try{
   await request('/api/moderation/profiles/'+id+'/reset-'+resetPart,{token:account.token,method:'POST',payload:reason.trim()?{reason:reason.trim()}:{}});
   setVersion(v=>v+1);setResetPart(null);setReason('');setFeedback({text:'Зміни модерації збережено.'});
  }catch(err){setFeedback({error:true,text:explain(err)});}finally{setResetBusy(false);}
 }
 useEffect(()=>{
  const controller=new AbortController();
  setState({id,page});
  request('/api/profiles/'+encodeURIComponent(id)+'?page='+page,{signal:controller.signal}).then(
   profile=>{if(!controller.signal.aborted)setState({id,page,profile});},
   error=>{if(!controller.signal.aborted)setState({id,page,error});});
  return ()=>controller.abort();
 },[id,page,version]);
 const current=state.id===id&&state.page===page?state:{};
 const p=current.profile;
 return <div className="shell game-page">
  <Link className="back-link" to="/">← До каталогу</Link>
  {!p&&!current.error&&<p role="status">Завантажуємо профіль…</p>}
  {current.error&&<p className="notice error" role="alert">{explain(current.error)}</p>}
  {p&&<>
   <header className="game-section">
    <div className="d-flex flex-wrap align-items-center gap-3"><ProfileAvatar path={p.avatarPath} nickname={p.nickname}/><h1 className="m-0">{p.nickname}</h1></div>
    {account.profile?.id===p.id&&<Link className="btn btn-quiet mt-3" to="/settings">Налаштування профілю</Link>}
    {account.status==='ready'&&!account.profile.blocked&&account.profile.id!==p.id&&!p.blocked&&
     <div className="mt-3"><ReportButton targetType="profile" targetId={p.id}/></div>}
    {account.status==='ready'&&!account.profile.blocked&&['moderator','admin'].includes(account.profile.role)&&account.profile.id!==p.id&&!p.blocked&&
     <div className="mt-3 d-flex flex-wrap gap-2">
      <button type="button" className="btn btn-quiet" disabled={resetBusy} onClick={()=>setResetPart('nickname')}>Скинути нікнейм</button>
      {p.avatarPath&&<button type="button" className="btn btn-quiet" disabled={resetBusy} onClick={()=>setResetPart('avatar')}>Скинути аватар</button>}
     </div>}
    {resetPart&&<form onSubmit={reset} className="notice mt-3">
     <label htmlFor="staff-reset-reason">Причина скидання (необов’язково)</label>
     <textarea id="staff-reset-reason" className="form-control mt-2" maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/>
     <button type="submit" className="btn btn-danger mt-2" disabled={resetBusy}>Підтвердити скидання {resetPart==='avatar'?'аватара':'нікнейму'}</button>{' '}
     <button type="button" className="btn btn-quiet mt-2" disabled={resetBusy} onClick={()=>{setResetPart(null);setReason('');}}>Скасувати</button>
    </form>}
    {feedback&&<p className={'notice mt-3'+(feedback.error?' error':'')} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
   </header>
   <section className="game-section" aria-label="Відгуки автора"><h2>Відгуки автора</h2>
    {!p.reviews.length&&<p className="review-empty">{p.total?'На цій сторінці немає відгуків.':'Відгуків поки немає.'}</p>}
    <div className="d-grid gap-3">{p.reviews.map(r=><article className="review-card" key={r.id}><div className="review-meta">
     <Link to={'/games/'+r.gameId+'#reviews'}>{r.gameTitle}</Link><strong>{r.overallScore}/100</strong>
    </div><p>{r.body}</p></article>)}</div>
    {p.total>10&&<nav className="pagination-nav" aria-label="Сторінки відгуків автора">
     <button type="button" className="btn btn-quiet" disabled={page<=1} onClick={()=>setParams({page:page-1})}>Назад</button>
     <span>{page} / {Math.ceil(p.total/10)}</span>
     <button type="button" className="btn btn-quiet" disabled={page>=Math.ceil(p.total/10)} onClick={()=>setParams({page:page+1})}>Далі</button>
    </nav>}
   </section>
  </>}
 </div>;
}

function readFile(file){
 return new Promise((resolve,reject)=>{
  const r=new FileReader();
  r.onload=()=>resolve(String(r.result).split(',',2)[1]);
  r.onerror=reject;r.readAsDataURL(file);
 });
}
export function ProfileSettings(){
 const account=useAccount(), navigate=useNavigate();
 const [profile,setProfile]=useState(null),[nick,setNick]=useState(''),[file,setFile]=useState(null),[remove,setRemove]=useState(false);
 const [confirm,setConfirm]=useState(false),[notice,setNotice]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const authId=account.profile?.id;
 useEffect(()=>{
  if(account.status!=='ready'||!account.token)return;
  const controller=new AbortController();
  request('/api/account/me',{token:account.token,signal:controller.signal}).then(
   p=>{if(!controller.signal.aborted){setProfile(p);setNick(p.nickname);}},
   e=>{if(!controller.signal.aborted)setErr(explain(e));});
  return ()=>controller.abort();
 },[account.status,authId,account.token]);
 async function save(event){
  event.preventDefault();const fileInput=event.currentTarget.elements.namedItem('profile-avatar');setErr('');setNotice('');
  if(!profile||busy||profile.blocked)return;
  if(!validNickname(nick)){setErr('Нік має містити від 3 до 24 символів.');return;}
  if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2*1024*1024)){setErr(messages.invalid_avatar);return;}
  setBusy(true);
  try{
   const patch={nickname:nick.trim(),...(remove?{removeAvatar:true}:{}),...(file?{avatar:{contentType:file.type,data:await readFile(file)}}:{})};
   const response=await request('/api/account/me',{token:account.token,method:'PATCH',payload:patch});
   setProfile(response.profile);setNick(response.profile.nickname);setFile(null);setRemove(false);if(fileInput)fileInput.value='';
   account.reload();
   setNotice(response.cleanupPending?'Профіль оновлено, але старий файл не вдалося прибрати.':'Зміни збережено.');
  }catch(e){setErr(explain(e));}finally{setBusy(false);}
 }
 async function erase(){
  if(!confirm||busy)return;
  setBusy(true);setErr('');
  try{
   const result=await request('/api/account/me',{token:account.token,method:'DELETE',payload:{confirm:true}});
   try{await account.signOut();}catch{/* Profile is already removed. */}
   if(result.cleanupPending){
    setProfile(null);setNotice('Профіль і відгуки видалено. Не вдалося завершити очищення даних входу або файлів.');
   }else navigate('/',{replace:true});
  }catch(e){setErr(explain(e));}finally{setBusy(false);}
 }
 return <div className="shell review-editor">
  <Link to="/" className="back-link">← До каталогу</Link><h1>Налаштування профілю</h1>
  {account.status==='loading'&&<p role="status">Завантажуємо профіль…</p>}
  {['guest','expired','incomplete'].includes(account.status)&&!notice&&<p>Щоб редагувати профіль, <Link to="/login">увійди</Link>.</p>}
  {notice&&<p className="notice" role="status">{notice}</p>}
  {err&&<p className="notice error" role="alert">{err}</p>}
  {profile&&account.status==='ready'&&<>
   <Link to={'/profiles/'+profile.id}>Відкрити публічний профіль</Link>
   {profile.blocked?<p className="notice mt-3">Акаунт заблоковано. Причина: {profile.blockReason}</p>:
    <form className="review-form mt-3" onSubmit={save}>
     <div className="review-field"><label className="form-label" htmlFor="profile-nickname">Нікнейм</label>
      <input className="form-control" id="profile-nickname" value={nick} onChange={e=>setNick(e.target.value)} required/>
     </div>
     <div className="review-field"><ProfileAvatar path={remove?null:profile.avatarPath} nickname={nick}/>
      <label className="form-label mt-3" htmlFor="profile-avatar">Аватар (JPEG, PNG або WebP до 2 МБ)</label>
      <input id="profile-avatar" className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setFile(e.target.files?.[0]??null);setRemove(false);}}/>
      {profile.avatarPath&&<label className="mt-2"><input type="checkbox" checked={remove} onChange={e=>{setRemove(e.target.checked);if(e.target.checked){setFile(null);document.getElementById('profile-avatar').value='';}}}/> Прибрати аватар</label>}
     </div><div><button className="btn btn-accent" disabled={busy}>Зберегти зміни</button></div>
    </form>}
   <section className="game-section"><h2>Видалення акаунта</h2>
    {!confirm?<button type="button" className="btn btn-quiet" onClick={()=>setConfirm(true)}>Видалити мій акаунт</button>:
     <div className="notice"><p>Профіль, тексти відгуків і бали буде видалено. Скасувати це не можна.</p>
      <button type="button" className="btn btn-danger" disabled={busy} onClick={erase}>Підтвердити видалення</button>{' '}
      <button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>setConfirm(false)}>Скасувати</button>
     </div>}
   </section>
  </>}
 </div>;
}
