import React,{useState} from 'react';
import {useAccount} from './Account.jsx';
import {friendlyError,request} from './services.js';
export const categories={harassment:'Цькування',spam:'Спам',inappropriate:'Неприйнятний вміст',other:'Інше'};
export function ReportButton({targetType,targetId}){
 const a=useAccount(), [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false);
 const [category,setCategory]=useState('harassment'),[part,setPart]=useState('nickname'),[explanation,setExplanation]=useState('');
 if(a.status!=='ready'||a.profile?.blocked||(targetType==='profile'&&a.profile?.id===targetId))return null;
 async function submit(e){e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{await request('/api/reports',{method:'POST',token:a.token,payload:{targetType,targetId,category,explanation,...(targetType==='profile'?{profilePart:part}:{})}});setSent(true);setOpen(false);}
  catch(e){setError(friendlyError(e));}finally{setBusy(false);}
 }
 if(sent)return <small role="status">Скаргу надіслано.</small>;
 return <div>
  {!open?<button type="button" className="btn btn-quiet" onClick={()=>setOpen(true)}>Поскаржитися</button>:
  <form className="notice" onSubmit={submit} aria-label="Подати скаргу">
   {targetType==='profile'&&<label className="d-block">На що скарга?<select className="form-select" value={part} onChange={e=>setPart(e.target.value)}><option value="nickname">Нікнейм</option><option value="avatar">Аватар</option></select></label>}
   <label className="d-block">Причина<select className="form-select" value={category} onChange={e=>setCategory(e.target.value)}>
    {Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select></label>
   <label className="d-block">Пояснення<textarea className="form-control" value={explanation} maxLength={1000} required={category==='other'} onChange={e=>setExplanation(e.target.value)}/></label>
   {error&&<p role="alert" className="notice error">{error}</p>}
   <button type="submit" className="btn btn-accent mt-2" disabled={busy}>Надіслати скаргу</button>{' '}
   <button type="button" className="btn btn-quiet mt-2" disabled={busy} onClick={()=>{setOpen(false);setError('');}}>Скасувати</button>
  </form>}
 </div>;
}

