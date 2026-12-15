import React,{useEffect,useState} from 'react';
import {useAccount} from './Account.jsx';
import {request,friendlyError,assetUrl} from './services.js';
import {Link} from 'react-router-dom';
const base='/api/staff/catalog';
const blank={title:'',year:new Date().getFullYear(),description:'',coverPath:'',developer:'',publisher:'',genres:[],platforms:[],stores:[],screenshots:[],trailer:''};
const storeLabels={steam:'Steam',epic:'Epic Games',gog:'GOG',playstation:'PlayStation Store',xbox:'Xbox Store',nintendo:'Nintendo eShop',app_store:'App Store',google_play:'Google Play',official:'Офіційний сайт'};
const statuses={pending:'Очікує рішення',approved:'Схвалено',rejected:'Відхилено',withdrawn:'Відкликано',stale:'Застаріла'};
export function CatalogAdmin(){
 const account=useAccount();
 const [view,setView]=useState(null),[target,setTarget]=useState(null),[form,setForm]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[reasons,setReasons]=useState({});
 async function api(path='',options={}){return request(base+path,{...options,token:account.token});}
 useEffect(()=>{let active=true;if(account.token)api().then(x=>{if(active)setView(x);},e=>{if(active)setError(friendlyError(e));});return()=>{active=false;};},[account.token]);
 const change=(key,value)=>setForm(prev=>({...prev,[key]:value}));
 function catalogError(e){
  if(e.code==='catalog_error'){
   if(e.status===409)return 'Запис уже існує або його було змінено. Відкрий актуальну версію.';
   if(e.status===400)return 'Перевір дані гри та вибрані довідники.';
   if(e.status===403)return 'Недостатньо прав для цієї дії.';
   if(e.status===404)return 'Гру або пропозицію не знайдено.';
  }
  if(e.catalogUpload)return e.message;
  if(e.code==='invalid_catalog')return 'Перевір поля гри й посилання.';
  if(e.code==='invalid_image')return 'Завантаж зображення для цієї гри повторно.';
  return friendlyError(e);
 }
 function run(fn){
  setBusy(true);setMessage('');setError('');
  return Promise.resolve().then(fn).catch(e=>setError(catalogError(e))).finally(()=>setBusy(false));
 }
 async function act(action,id,data,reason){
  const result=await api('/action',{method:'POST',payload:{action,target:id,data,reason}});
  setView(await api());
  setMessage(result.status==='stale'?'Пропозиція застаріла. Підготуй нову правку.':'Зміни збережено.');
  return result;
 }
 function edit(id){
  return run(async()=>{const next=id?await api('/games/'+id):blank;setTarget(id);setForm(next);});
 }
 function upload(file,cover){
  if(!file)return;
  return run(async()=>{
   const res=await fetch(base+'/image',{method:'POST',headers:{Authorization:'Bearer '+account.token,'Content-Type':file.type},body:file});
   const result=await res.json();
   if(!res.ok)throw Object.assign(Error(result.error?.message??'Не вдалося завантажити зображення.'),{catalogUpload:true});
   setForm(old=>cover?{...old,coverPath:result.path}:{...old,screenshots:[...old.screenshots,result.path]});
  });
 }
 const admin=view?.role==='admin';
 return <section aria-label="Керування каталогом">
  <h2>Каталог ігор</h2>
  {error&&<p className="notice error" role="alert">{error}</p>}
  {message&&<p className="notice" role="status">{message}</p>}
  {!view&&!error&&<p role="status">Завантажуємо каталог…</p>}
  {view&&<>
  <button className="btn btn-accent mb-3" disabled={busy} type="button" onClick={()=>edit(null)}>{admin?'Додати гру':'Запропонувати гру'}</button>
  {form&&<form className="review-form mb-4" onSubmit={e=>{e.preventDefault();run(async()=>{await act(admin?'apply':'propose',target,form);setForm(null);});}}>
  <h3>{target?'Редагування гри':'Нова гра'}</h3>
  <label className="form-label">Назва <input className="form-control" required maxLength={160} value={form.title} onChange={e=>change('title',e.target.value)}/></label>
  <label className="form-label">Рік <input className="form-control" required type="number" min={1950} max={2100} value={form.year} onChange={e=>change('year',Number(e.target.value))}/></label>
  <label className="form-label">Опис <textarea className="form-control" required maxLength={5000} value={form.description} onChange={e=>change('description',e.target.value)}/></label>
  {['developer','publisher'].map((key,i)=><label className="form-label" key={key}>{i?'Видавець':'Розробник'} <input className="form-control" maxLength={120} value={form[key]??''} onChange={e=>change(key,e.target.value)}/></label>)}
  <label className="form-label">Обкладинка {form.coverPath&&<small> (завантажено)</small>} <input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{upload(e.target.files[0],true);e.target.value='';}}/></label>
  <label className="form-label">Скриншот (до восьми) <input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||form.screenshots.length>=8} onChange={e=>{upload(e.target.files[0],false);e.target.value='';}}/></label>
  {form.screenshots.map((x,i)=><button key={x+i} type="button" className="btn btn-quiet" onClick={()=>change('screenshots',form.screenshots.filter((_,j)=>i!==j))}>Прибрати скриншот {i+1}</button>)}
  <label className="form-label">Посилання на трейлер YouTube <input className="form-control" type="url" value={form.trailer??''} onChange={e=>change('trailer',e.target.value)}/></label>
  {['genres','platforms'].map((key,i)=><fieldset key={key}><legend>{i?'Платформи':'Жанри (хоча б один)'}</legend>
   {view[key].map(x=><label className="form-check" key={x.id}><input className="form-check-input" type="checkbox" checked={form[key].includes(x.id)}
    onChange={e=>{const selected=e.target.checked;setForm(old=>({...old,[key]:selected?[...old[key],x.id]:old[key].filter(id=>id!==x.id),stores:key==='platforms'&&!selected?old.stores.filter(s=>s.platformId!==x.id):old.stores}));}}/> {x.name}</label>)}
  </fieldset>)}
  {form.stores.map((s,i)=><div className="d-flex gap-2 my-2 flex-wrap" key={i}>
  <select aria-label="Платформа магазину" className="form-select" value={s.platformId} onChange={e=>change('stores',form.stores.map((v,j)=>j===i?{...v,platformId:e.target.value}:v))}>
   {view.platforms.filter(p=>form.platforms.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
  <select aria-label="Магазин" className="form-select" value={s.store} onChange={e=>change('stores',form.stores.map((v,j)=>j===i?{...v,store:e.target.value}:v))}>
   {Object.entries(storeLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
  <input aria-label="Посилання магазину" type="url" required className="form-control" value={s.url} onChange={e=>change('stores',form.stores.map((v,j)=>j===i?{...v,url:e.target.value}:v))}/>
  <button type="button" className="btn btn-quiet" onClick={()=>change('stores',form.stores.filter((_,j)=>j!==i))}>Видалити посилання</button></div>)}
  <button type="button" className="btn btn-quiet" disabled={!form.platforms.length||form.stores.length>=40} onClick={()=>change('stores',[...form.stores,{platformId:form.platforms[0],store:'steam',url:''}])}>Додати магазин</button>
  <div className="d-flex gap-2"><button className="btn btn-accent" disabled={busy||!form.coverPath||!form.genres.length}>{admin?'Зберегти':'Подати пропозицію'}</button>
  <button className="btn btn-quiet" type="button" disabled={busy} onClick={()=>setForm(null)}>Скасувати</button></div></form>}
  <h3>Ігри</h3>
  <ul className="list-unstyled">{view.games.map(g=><li className="d-flex gap-2 flex-wrap align-items-center mb-2" key={g.id}>
   <Link to={'/games/'+g.id}>{g.title}</Link>{g.archived&&<small>В архіві</small>}
   <button className="btn btn-quiet" disabled={busy} onClick={()=>edit(g.id)}>{admin?'Редагувати':'Запропонувати правку'}</button>
   {admin&&<button className="btn btn-quiet" disabled={busy} onClick={()=>run(()=>act(g.archived?'restore':'archive',g.id))}>{g.archived?'Відновити':'Архівувати'}</button>}
  </li>)}</ul>
  <h3>Пропозиції</h3>
  {!view.proposals.length&&<p>Пропозицій поки немає.</p>}
  {view.proposals.map(p=><article className="review-card mb-2" key={p.id}>
    <h4>{p.proposed_data.title}</h4><p>{p.kind==='add'?'Нова гра':'Правка гри'} · {statuses[p.status]}</p>
    <details className="mb-2"><summary>Переглянути пропозицію</summary><p>{p.proposed_data.description}</p>
    {[p.proposed_data.coverPath,...p.proposed_data.screenshots].map((path,i)=>assetUrl(path)&&<img key={path+i}
    className="img-fluid rounded m-1" src={assetUrl(path)} width="180" loading="lazy" alt={i?'Скриншот '+i:'Обкладинка'}/>)}
    <p>{p.proposed_data.year} · {p.proposed_data.developer} · {p.proposed_data.publisher}</p>
    <p>{p.proposed_data.genres.map(id=>view.genres.find(x=>x.id===id)?.name??id).join(', ')}</p>
    {p.proposed_data.stores.map(s=><p key={s.platformId+s.store}><a href={s.url} target="_blank" rel="noreferrer">{storeLabels[s.store]}</a></p>)}</details>
    {p.status==='pending'&&admin&&<><label className="form-label">Пояснення рішення <input className="form-control" maxLength={1000} value={reasons[p.id]??''} onChange={e=>setReasons(v=>({...v,[p.id]:e.target.value}))}/></label>
    <div className="d-flex gap-2"><button type="button" className="btn btn-accent" disabled={busy} onClick={()=>run(()=>act('approve',p.id,undefined,reasons[p.id]))}>Схвалити</button>
    <button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>run(()=>act('reject',p.id,undefined,reasons[p.id]))}>Відхилити</button></div></>}
    {p.status==='pending'&&p.proposed_by===view.actorId&&<button type="button" className="btn btn-quiet" disabled={busy} onClick={()=>run(()=>act('withdraw',p.id))}>Відкликати</button>}
  </article>)}
  </>}
 </section>;
}
