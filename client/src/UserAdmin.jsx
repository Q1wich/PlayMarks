import React,{useEffect,useState} from 'react';
import {useAccount} from './Account.jsx';
import {request,friendlyError} from './services.js';
export function UserAdmin(){
 const {token}=useAccount();
 const [data,setData]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [busy,setBusy]=useState(false),[pending,setPending]=useState(null),[reason,setReason]=useState(''),[hide,setHide]=useState(false);
 const [filter,setFilter]=useState('');
 const reload=async()=>setData(await request('/api/staff/accounts',{token}));
 useEffect(()=>{if(token)reload().catch(e=>setError(friendlyError(e)));},[token]);
 function open(action,id,title){setPending({action,id,title});setReason('');setHide(false);setError('');setMessage('');}
 async function confirm(e){
  e.preventDefault();
  if(!pending||busy)return;
  setBusy(true);setError('');
  try{
   const result=await request('/api/staff/accounts',{token,method:'POST',payload:{action:pending.action,id:pending.id,reason,hide}});
   setMessage(pending.action==='restore'?'Відновлено відгуків: '+result.restored+'.':'Дію виконано.');
   setPending(null);await reload();
  }catch(e){setError(friendlyError(e));}finally{setBusy(false);}
 }
 const btn=(a,id,label)=><button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>open(a,id,label)}>{label}</button>;
 return <section>
  <h2>Користувачі й блокування</h2>
  {error&&<p className="notice error" role="alert">{error}</p>}
  {message&&<p className="notice" role="status">{message}</p>}
  {pending&&<form className="notice" onSubmit={confirm}>
   <h3>{pending.title}</h3>
   {['block','propose','approve','reject'].includes(pending.action)&&<label>Причина<textarea className="form-control" maxLength={1000} required={['block','propose'].includes(pending.action)} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
   {['block','approve'].includes(pending.action)&&<p><label><input type="checkbox" checked={hide} onChange={e=>setHide(e.target.checked)}/> Приховати всі видимі відгуки цього користувача</label></p>}
   <button className="btn btn-accent" disabled={busy}>Підтвердити</button>{' '}
   <button className="btn btn-quiet" disabled={busy} type="button" onClick={()=>setPending(null)}>Скасувати</button>
  </form>}
  {!data&&!error&&<p role="status">Завантажуємо…</p>}
  {data&&<>
   <h3>Відкриті пропозиції</h3>
   {!data.proposals.length&&<p>Відкритих пропозицій немає.</p>}
   {data.proposals.map(p=><article className="review-card" key={p.id}><strong>{p.nickname}</strong><p>{p.reason}</p>
     {data.admin&&<>{btn('approve',p.id,'Схвалити блокування')}{btn('reject',p.id,'Відхилити')}</>}{p.own&&btn('withdraw',p.id,'Відкликати')}
   </article>)}
   {data.admin&&<><h3>Партії прихованих відгуків</h3>{!data.batches.length&&<p>Немає партій для відновлення.</p>}
     {data.batches.map(b=><article className="review-card" key={b.id}><strong>{b.nickname}</strong> {btn('restore',b.id,'Відновити відгуки цієї партії')}</article>)}</>}
   <h3>Користувачі</h3>
   <label>Пошук за ніком <input className="form-control" type="search" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
   {data.users.filter(u=>u.nickname.toLowerCase().includes(filter.trim().toLowerCase())).map(u=><article className="review-card" key={u.id}><strong>{u.nickname}</strong>
    <p>{u.role==='moderator'?'Модератор':'Користувач'}{u.blocked?' · Заблоковано':''}</p>
    {!data.admin&&!u.blocked&&u.role==='user'&&btn('propose',u.id,'Запропонувати блокування')}
    {data.admin&&(u.blocked?btn('unblock',u.id,'Розблокувати'):u.role==='moderator'?btn('revoke',u.id,'Зняти роль модератора'):<>{btn('block',u.id,'Заблокувати')}{btn('grant',u.id,'Призначити модератором')}</>)}
   </article>)}
  </>}
 </section>;
}