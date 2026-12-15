import React,{useEffect,useState} from 'react';
import {useAccount} from './Account.jsx';
import {request} from './services.js';

const actions={
 proposal_closed_target_deleted:'Пропозицію закрито: цільовий акаунт видалено',
 proposal_closed_author_deleted:'Пропозицію закрито: акаунт автора видалено',
 proposal_stale:'Пропозиція застаріла',auto_cleanup:'Автоматичне очищення',
 review_hidden:'Відгук приховано',review_hidden_in_batch:'Відгук приховано під час блокування',
 review_restored_from_batch:'Відгук відновлено з партії',review_submitted:'Відгук подано на перевірку',
 review_submission_withdrawn:'Подання відкликано',review_recheck_approved:'Повторну перевірку схвалено',
 review_recheck_rejected:'Повторну перевірку відхилено',nickname_reset:'Нік скинуто',avatar_reset:'Аватар скинуто',
 user_blocked:'Акаунт заблоковано',user_unblocked:'Блокування знято',moderator_granted:'Призначено модератора',
 moderator_revoked:'Роль модератора знято',account_deleted:'Акаунт видалено',report_resolved:'Скаргу розглянуто',
 game_added:'Гру додано',game_updated:'Гру оновлено',game_archived:'Гру архівовано',game_restored:'Гру відновлено',
 game_proposal_approved:'Пропозицію каталогу схвалено',game_proposal_rejected:'Пропозицію каталогу відхилено',
 ban_proposal_approved:'Блокування схвалено',ban_proposal_rejected:'Блокування відхилено',proposal_withdrawn:'Пропозицію відкликано',
};
const date=new Intl.DateTimeFormat('uk',{dateStyle:'short',timeStyle:'short'});
export function AuditView(){
 const {token}=useAccount();
 const [cursor,setCursor]=useState(null);
 const [data,setData]=useState(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  setData(null);setError(false);
  request('/api/staff/audit'+(cursor?'?before='+cursor:''),{token,signal:c.signal}).then(
   d=>{if(!c.signal.aborted)setData(d);},()=>{if(!c.signal.aborted)setError(true);});
  return ()=>c.abort();
 },[token,cursor]);
 return <section aria-labelledby="audit-heading">
  <h2 id="audit-heading">Журнал дій</h2>
  {error?<p role="alert" className="notice error">Не вдалося завантажити журнал.</p>:!data?<p role="status">Завантажуємо…</p>:data.items.length===0?<p>Записів ще немає.</p>:
   <div className="table-responsive"><table className="table table-dark align-middle"><thead><tr><th scope="col">Дія</th><th scope="col">Виконавець</th><th scope="col">Коли</th><th scope="col">Підстава</th></tr></thead>
   <tbody>{data.items.map(i=><tr key={i.id}><td>{actions[i.action]??i.action}<br/><small title={i.operation_id}>Операція {i.operation_id.slice(0,8)}</small></td><td>{i.actor}</td><td>{date.format(new Date(i.created_at))}</td><td>{i.reason??'—'}</td></tr>)}</tbody></table></div>}
  {cursor&&<button type="button" className="btn btn-quiet" onClick={()=>setCursor(null)}>Найновіші записи</button>}
  {data?.next&&<button type="button" className="btn btn-quiet" onClick={()=>setCursor(data.next)}>Старіші записи</button>}
 </section>;
}
