import { randomUUID } from 'node:crypto';

const MIME = new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']]);
const PREFIX = /^(?:avatars|catalog\/uploads)\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/i;
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const BUCKET = 'playmarks-media';
const MAX = { avatars: 2*1024*1024, catalog: 5*1024*1024 };
function validBytes(b,mime) {
    if (!Buffer.isBuffer(b) || b.length < 16) return false;
    if (mime==='image/png') return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    if (mime==='image/jpeg') return b[0]===255 && b[1]===216 && b[2]===255 && b[b.length-2]===255 && b[b.length-1]===217;
    return mime==='image/webp' && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP'
        && b.readUInt32LE(4)+8===b.length;
}
export function createPlatformServices({projectRef, secret, fetcher=fetch}) {
    if (!/^[a-z0-9]{20}$/.test(projectRef??'') ||
        !/^sb_secret_[A-Za-z0-9_-]{16,180}$/.test(secret??'')) throw new Error('Invalid server-only Supabase credentials.');
    const endpoint = 'https://' + projectRef + '.supabase.co';
    const call = (path, { headers, ...init }={}) => fetcher(endpoint + path,
        { ...init, redirect:'error', signal:AbortSignal.timeout(18000), headers:{...headers, apikey:secret} });
    const json = data => ({ headers:{'content-type':'application/json'},body:JSON.stringify(data) });
    return {
        async ensureBucket() {
            const get = () => call('/storage/v1/bucket/'+BUCKET);
            let result = await get();
            if (result.status===404 || result.status===400) {
                const added = await call('/storage/v1/bucket',{method:'POST',...json({
                    id:BUCKET,name:BUCKET,public:true,file_size_limit:MAX.catalog,allowed_mime_types:[...MIME.keys()],
                })});
                if (!added.ok && ![400,409].includes(added.status)) throw new Error('Storage bucket could not be created.');
                result = await get();
            }
            if (!result.ok || !(await result.json()).public) throw new Error('PlayMarks media bucket is not public.');
        },
        assets: {
            async save({ kind,bytes,contentType }) {
                if (!Object.hasOwn(MAX,kind) || !MIME.has(contentType) || !validBytes(bytes,contentType) || bytes.length>MAX[kind]) {
                    throw Object.assign(new Error('Invalid image.'),{ code:'invalid_image',status:400 });
                }
                const path = (kind === 'catalog'?'catalog/uploads':kind)+'/'+randomUUID()+'.'+MIME.get(contentType);
                const response=await call('/storage/v1/object/'+BUCKET+'/'+path,{
                    method:'POST', body:bytes, headers:{'content-type':contentType,'cache-control':'900','x-upsert':'false'},
                });
                if (!response.ok) throw new Error('Image could not be uploaded.');
                return path;
            },
            async remove(path) {
                // Never erase cards seeded locally, arbitrary paths, or a different bucket.
                if (typeof path !== 'string' || !PREFIX.test(path)) return;
                const response=await call('/storage/v1/object/'+BUCKET,{method:'DELETE',...json({prefixes:[path]})});
                if (!response.ok && response.status!==404) throw new Error('Image could not be removed.');
            },
        },
        async deleteAuthUser(id) {
            if (typeof id!=='string'||!ID.test(id)) throw new Error('Invalid Auth user ID.');
            const response=await call('/auth/v1/admin/users/'+id,{method:'DELETE',...json({should_soft_delete:false})});
            if (!response.ok && response.status!==404) throw new Error('Auth cleanup failed.');
        },
    };
}
