import React,{useEffect,useState} from 'react';
import {useAccount} from './Account.jsx';
import {friendlyError,request} from './services.js';
import {categories} from './ReportButton.jsx';
export function ReviewModeration(){
 const {token}=useAccount();
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[reason,setReason]=useState('');
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{if(!token)return;const c=new AbortController();
   request('/api/moderation/reports',{token,signal:c.signal}).then(x=>{if(!c.signal.aborted)setData(x);},e=>{if(!c.signal.aborted)setError(friendlyError(e));});
   return ()=>c.abort();
 },[token,refresh]);
 async function run(path,extra={}){
  if(busy)return;setBusy(true);setError('');setNote('');
  try{const result=await request('/api/moderation/'+path,{token,method:'POST',payload:{...extra,reason}});setRefresh(x=>x+1);setNote(result.cleanupPending ? 'Аватар приховано, але файл зі сховища ще не видалено.' : 'Дію збережено.');setReason('');}
  catch(e){setError(friendlyError(e));}finally{setBusy(false);}
 }
 const btn=(label,path,extra,disabled=false)=><button className="btn btn-quiet" type="button" disabled={busy||disabled} onClick={()=>run(path,extra)}>{label}</button>;
 return <section aria-label="Скарги й повторна перевірка">
  <h2>Скарги й повторна перевірка</h2>
  {error&&<div className="notice error" role="alert">{error}</div>}
  {note&&<div className="notice" role="status">{note}</div>}
  <label className="d-block">Примітка до дії <input className="form-control" maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  <h3 className="mt-4">Відкриті скарги</h3>
  {data?.reports.length===0&&<p>Немає скарг.</p>}
  {data?.reports.map(r=><article className="review-card mb-3" key={r.id}>
   <strong>{categories[r.category]??r.category}</strong>
   <p>{r.review_id?'Відгук':r.profile_part==='avatar'?'Аватар':'Нікнейм'}</p>
   {r.explanation&&<p>{r.explanation}</p>}
   {r.body&&<blockquote>{r.body}</blockquote>}
   {r.nickname&&<p>{r.nickname}</p>}
   {r.review_id&&r.moderation_state==='visible'&&r.body&&btn('Приховати відгук','reviews/'+r.review_id+'/hide',{reportId:r.id})}
   {r.profile_id&&r.nickname&&btn(r.profile_part==='avatar'?'Скинути аватар':'Скинути нікнейм','profiles/'+r.profile_id+'/reset-'+r.profile_part,{reportId:r.id})}
   {btn('Закрити: вжито заходів','reports/'+r.id+'/resolve',{resolution:'action_taken'})}
   {btn('Без порушення','reports/'+r.id+'/resolve',{resolution:'no_violation'})}
   {btn('Матеріал видалено','reports/'+r.id+'/resolve',{resolution:'content_removed'})}
  </article>)}
  <h3 className="mt-4">Повторна перевірка</h3>
  {data?.submissions.length===0&&<p>Немає відгуків у черзі.</p>}
  {data?.submissions.map(x=><article className="review-card mb-3" key={x.id}>
   <strong>{x.title} · {x.nickname} · {x.overall_score}/100</strong><p>{x.body}</p>
   {x.archived&&<p>Гра в архіві. Перевірку призупинено.</p>}
   {x.own&&<p>Власний відгук має перевіряти інший модератор.</p>}
   {btn('Схвалити','reviews/'+x.id+'/approve',{},x.archived||x.own)}
   {btn('Відхилити','reviews/'+x.id+'/reject',{},x.archived||x.own)}
  </article>)}
 </section>;
}

