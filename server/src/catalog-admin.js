import express from 'express';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const stores=new Set(['steam','epic','gog','playstation','xbox','nintendo','app_store','google_play','official']);
const asset=/^catalog\/(?:[a-z0-9-]+\/(?:cover\.jpg|screenshot-[0-9]+\.png)|uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp))$/i;
const str=(x,max,required=false)=>typeof x==='string'&&[...x.trim()].length<=max&&!x.includes('\0')&&(!required||x.trim())?x.trim():null;
function url(x,hosts=null){
 try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&(!hosts||hosts.includes(u.hostname))&&u.href.length<=2000?u.href:null;}
 catch{return null;}
}
const ids=(xs,max)=>Array.isArray(xs)&&xs.length<=max&&xs.every(x=>typeof x==='string'&&uuid.test(x))&&new Set(xs.map(x=>x.toLowerCase())).size===xs.length;
export function catalogInput(d){
 if(!d||typeof d!=='object'||Array.isArray(d))return null;
 const {title,description,year,revision,genres,platforms,stores:links,screenshots,coverPath}=d;
 const trailer=d.trailer?url(d.trailer,['youtube.com','www.youtube.com','youtu.be']):null;
 if(!str(title,160,true)||!str(description,5000,true)||!Number.isInteger(year)||year<1950||year>2100||
 !ids(genres,20)||!genres.length||!ids(platforms,20)||typeof coverPath!=='string'||!asset.test(coverPath)||
 !Array.isArray(screenshots)||screenshots.length>8||!screenshots.every(x=>typeof x==='string'&&asset.test(x))||
 !Array.isArray(links)||links.length>40||d.trailer&&!trailer||
 (revision!=null&&(!Number.isSafeInteger(revision)||revision<1))||
 (d.developer && str(d.developer,120)===null)||(d.publisher && str(d.publisher,120)===null))return null;
 const ps=platforms.map(x=>x.toLowerCase()); const unique=new Set();
 for(const x of links){
  if(!x||typeof x.platformId!=='string'||!ps.includes(x.platformId.toLowerCase())||!stores.has(x.store)||!url(x.url))return null;
  const key=x.platformId.toLowerCase()+':'+x.store;
  if(unique.has(key))return null; unique.add(key);
 }
 return {title:title.trim(),description:description.trim(),year,revision:revision??null,genres,platforms,stores:links.map(({platformId,store,url:x})=>({platformId,store,url:url(x)})),screenshots,coverPath,trailer,developer:str(d.developer,120)||null,publisher:str(d.publisher,120)||null};
}
const error=(res,status,code,message)=>res.status(status).json({error:{code,message}});
export function createCatalogAdminRouter({db,verifyAccessToken,assets}){
 const r=express.Router(); const uploaded=new Map();
 r.use('/staff/catalog',async(req,res,next)=>{
  res.set('Cache-Control','no-store'); const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization')??'')?.[1];
  if(!token||token.length>8192)return error(res,401,'unauthenticated','Увійди в акаунт.');
  try{req.catalogAuth=await verifyAccessToken(token);}catch{return error(res,503,'auth_unavailable','Не вдалося перевірити сесію.');}
  if(!req.catalogAuth||!uuid.test(req.catalogAuth))return error(res,401,'unauthenticated','Увійди в акаунт.');
  next();
 });
 async function call(req,op,id=null,data={}){
  const {rows}=await db.query('SELECT playmarks_private.catalog_command($1::uuid,$2::text,$3::uuid,$4::jsonb) AS result',[req.catalogAuth,op,id,JSON.stringify(data)]);
  return rows[0].result;
 }
 const base='/staff/catalog';const json=express.json({limit:'64kb'});
 r.get(base,async(req,res)=>res.json(await call(req,'list')));
 r.get(base+'/games/:id',async(req,res)=>{
  if(!uuid.test(req.params.id))return error(res,400,'invalid_game','Некоректний ідентифікатор гри.');
  res.json(await call(req,'detail',req.params.id));
 });
 r.post(base+'/image',express.raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(req,res)=>{
  await call(req,'asset');
  const b=req.body,t=req.get('content-type')?.split(';')[0];
  const valid=Buffer.isBuffer(b)&&b.length>=16&&(t==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255||
   t==='image/png'&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
   t==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP');
  if(!valid)return error(res,400,'invalid_image','Потрібне зображення JPG, PNG або WebP до 5 МБ.');
  if(!assets)return error(res,503,'assets_unavailable','Завантаження зображень недоступне.');
  const saved=await assets.save({kind:'catalog',bytes:b,contentType:t});const path=typeof saved==='string'?saved:saved?.path;
  if(!path||!asset.test(path))return error(res,503,'assets_unavailable','Не вдалося зберегти зображення.');
  const now=Date.now();
  for(const [key,item] of uploaded)if(item.expires<=now)uploaded.delete(key);
  if(uploaded.size>=1024)uploaded.delete(uploaded.keys().next().value);
  uploaded.set(path,{owner:req.catalogAuth,expires:now+2*60*60*1000});
  res.status(201).json({path});
 });
 r.post(base+'/action',json,async(req,res)=>{
  const {action,target,data,reason}=req.body??{};
  if(!['apply','propose','approve','reject','withdraw','archive','restore'].includes(action)||
  (target!=null&&(typeof target!=='string'||!uuid.test(target)))||
  (target==null&&!['apply','propose'].includes(action))||(reason!=null&&str(reason,1000)===null))
  return error(res,400,'invalid_catalog','Перевір дані запиту.');
  const needs=['apply','propose'].includes(action),body=needs?catalogInput(data):{reason:str(reason,1000)||null};
  if(!body||(needs&&target!=null&&body.revision==null))return error(res,400,'invalid_catalog','Перевір поля гри та посилання.');
  if(needs){
   const existing=target?await call(req,'detail',target):null;
   const allowed=new Set(existing?[existing.coverPath,...existing.screenshots]:[]);
   for(const path of [body.coverPath,...body.screenshots]){
    const proof=uploaded.get(path);
    if(!allowed.has(path)&&!(proof?.owner===req.catalogAuth&&proof.expires>Date.now()))
      return error(res,400,'invalid_image','Завантаж зображення для цієї гри повторно.');
   }
  }
  res.json(await call(req,action,target??null,body));
 });
 r.use(base,(e,_req,res,next)=>{
  const messages={CT400:[400,'Перевір поля й довідники.'],CT403:[403,'Недостатньо прав.'],CT404:[404,'Запис не знайдено.'],CT409:[409,'Запис змінився або вже існує. Онови панель.'],23503:[400,'Невідома платформа або жанр.'],23514:[400,'Дані не відповідають вимогам.']};
  if(e.code&&messages[e.code])return error(res,messages[e.code][0],'catalog_error',messages[e.code][1]);
  if(e.status===413)return error(res,413,'image_too_large','Файл перевищує ліміт.');
  next(e);
 });
 return r;
}
