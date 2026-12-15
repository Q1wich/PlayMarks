import React,{useEffect,useState} from 'react';
import {request} from './services.js';
import './finish.css';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function catalogueQuery(params) {
    const out=new URLSearchParams();
    const search=params.get('q')?.trim().slice(0,160);
    if(search)out.set('q',search);
    for(const key of ['genre','platform']){
        [...new Set(params.getAll(key).filter(x=>UUID.test(x)))].slice(0,50).forEach(x=>out.append(key,x));
    }
    const year=params.get('year');
    if(/^\d{1,5}$/.test(year??'')&&Number(year)>0&&Number(year)<=32767)out.set('year',String(Number(year)));
    const sort=params.get('sort');
    if(sort==='year'||sort==='rating')out.set('sort',sort);
    const page=params.get('page');
    if(/^[1-9]\d{0,5}$/.test(page??'')&&Number(page)>1)out.set('page',page);
    return out;
}
export function CatalogFilters({params,update}) {
    const [options,setOptions]=useState(null);
    const [failed,setFailed]=useState(false);
    const [retry,setRetry]=useState(0);
    useEffect(()=>{
        const abort=new AbortController();
        request('/api/catalog/filters',{signal:abort.signal}).then(
            value=>{if(!abort.signal.aborted){setOptions(value);setFailed(false);}},
            ()=>{if(!abort.signal.aborted)setFailed(true);},
        );
        return ()=>abort.abort();
    },[retry]);
    function change(key,value,multiple=false) {
        const copy=catalogueQuery(params);
        copy.delete('page');
        if(multiple){
            const values=copy.getAll(key);
            copy.delete(key);
            (values.includes(value)?values.filter(x=>x!==value):[...values,value]).forEach(x=>copy.append(key,x));
        }else if(value&&value!=='name')copy.set(key,value);
        else copy.delete(key);
        update(copy);
    }
    function group(key,label,values) {
        const selected=params.getAll(key);
        return <details className="catalog-filter-menu"><summary>{label}{selected.length>0&&' ('+selected.length+')'}</summary>
            <fieldset><legend className="visually-hidden">{label}</legend>
                {values.map(x=><label key={x.id}><input type="checkbox" checked={selected.includes(x.id)}
                    onChange={()=>change(key,x.id,true)}/>{x.name}</label>)}
                {!values.length&&<span className="muted">Немає варіантів</span>}
            </fieldset>
        </details>;
    }
    return <div className="catalog-controls" aria-label="Фільтри каталогу">
        {options&&<>
            {group('genre','Жанри',options.genres)}
            {group('platform','Платформи',options.platforms)}
            <label><span>Рік</span><select aria-label="Рік виходу" value={params.get('year')??''} onChange={e=>change('year',e.target.value)}>
                <option value="">Усі роки</option>{options.years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
        </>}
        <label><span>Сортування</span><select value={params.get('sort')??'name'} onChange={e=>change('sort',e.target.value)}>
            <option value="name">За назвою</option><option value="year">Спочатку нові</option><option value="rating">За рейтингом</option>
        </select></label>
        {['genre','platform','year','sort'].some(k=>params.has(k))&&<button type="button" className="btn btn-quiet" onClick={()=>{
            const q=params.get('q');update(new URLSearchParams(q?{q}:{}));
        }}>Скинути фільтри</button>}
        {failed&&<button type="button" className="btn btn-quiet" onClick={()=>setRetry(i=>i+1)}>Повторити завантаження фільтрів</button>}
    </div>;
}
