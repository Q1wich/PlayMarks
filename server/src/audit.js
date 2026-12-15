import express from 'express';

export function createAuditRouter({db,verifyAccessToken}){
    const router=express.Router();
    const fail=(res,status,code)=>res.status(status).json({error:{code}});
    router.get('/staff/audit',async(req,res)=>{
        const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization')??'')?.[1];
        if(!token||token.length>8192)return fail(res,401,'unauthenticated');
        let uid;
        try{uid=await verifyAccessToken(token);}catch{return fail(res,503,'auth_unavailable');}
        if(!uid)return fail(res,401,'unauthenticated');
        const cursor=req.query.before;
        if(cursor!==undefined&&(typeof cursor!=='string'||!/^\d{1,19}$/.test(cursor)||BigInt(cursor)>9223372036854775807n))return fail(res,400,'invalid_parameter');
        try{
            const {rows:[row]}=await db.query('SELECT playmarks_private.audit_page($1::uuid,$2::bigint) AS items',[uid,cursor??null]);
            return res.json({items:row.items.slice(0,30),next:row.items.length>30?row.items[29].id:null});
        }catch(error){
            if(error.code==='AU403')return fail(res,403,'staff_only');
            throw error;
        }
    });
    return router;
}
