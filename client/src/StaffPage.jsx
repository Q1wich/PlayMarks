import React,{useState} from 'react';
import {Link,Navigate} from 'react-router-dom';
import {useAccount} from './Account.jsx';
import {ReviewModeration} from './ReviewModeration.jsx';
import {CatalogAdmin} from './CatalogAdmin.jsx';
import {UserAdmin} from './UserAdmin.jsx';
import {AuditView} from './AuditView.jsx';

const tabs={reviews:['Скарги й відгуки',ReviewModeration],catalog:['Каталог',CatalogAdmin],accounts:['Користувачі',UserAdmin],audit:['Журнал дій',AuditView]};
export function StaffPage(){
    const account=useAccount();
    const [tab,setTab]=useState('reviews');
    if(account.status==='guest'||account.status==='expired')return <Navigate to="/login" replace state={{from:'/staff'}}/>;
    if(account.status==='loading')return <div className="shell staff-shell" role="status">Перевіряємо права…</div>;
    if(!['moderator','admin'].includes(account.profile?.role)||account.profile?.blocked)return <div className="shell staff-shell"><h1>Панель недоступна</h1><p>Цей розділ лише для модераторів і адміністраторів.</p><Link to="/">До каталогу</Link></div>;
    const Content=tabs[tab][1];
    return <div className="shell staff-shell">
        <p className="eyebrow">PLAYMARKS · КЕРУВАННЯ</p>
        <h1>Панель керування</h1>
        <p className="muted">{account.profile.role==='admin'?'Адміністратор':'Модератор'}</p>
        <nav className="staff-tabs" aria-label="Розділи панелі">{Object.entries(tabs).map(([key,[label]])=>
            <button type="button" key={key} className="btn btn-quiet" aria-current={tab===key?'page':undefined} onClick={()=>setTab(key)}>{label}</button>)}</nav>
        <Content/>
    </div>;
}
