/** Explicit opt-in, single-owner HTTPS worker. Token lives only in memory, not logs/storage. */
type Connection={origin:string;token:string};
let connection:Connection|null=null;
export function cloudOrigin(raw:string):string|null{
 try{const u=new URL(raw.trim());return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname)?u.origin:null;}catch{return null;}
}
export function cloudConnected(){return connection!==null;}
export function disconnectCloud(){connection=null;}
async function call(c:Connection,path:string,signal:AbortSignal,body?:object):Promise<unknown>{
 const response=await fetch(c.origin+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+c.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
export async function connectCloud(raw:string,token:string,signal:AbortSignal):Promise<boolean>{
 const origin=cloudOrigin(raw);
 if(!origin||!/^[A-Za-z0-9_-]{32,128}$/.test(token))return false;
 const c={origin,token};
 try{const r=await call(c,'/v1/dnz/health',signal) as {service?:string};if(r.service!=='dnz-agent-v2')return false;connection=c;return true;}catch{return false;}
}
export function cloudRequest(text:string):{kind:'research'|'code'|'store';prompt:string}|null{
 const t=text.trim();
 if(t.length>500||/şifre|parola|password|otp|cvv|iban|(?:\d[ -]?){9,}/iu.test(t))return null;
 const m=t.match(/^bulutta\s+(araştır|kod yaz|mağaza taslağı hazırla)\s*:?\s*(.{2,450})$/iu);
 if(!m)return null;
 return {kind:m[1].toLocaleLowerCase('tr-TR')==='araştır'?'research':m[1].toLocaleLowerCase('tr-TR')==='kod yaz'?'code':'store',prompt:m[2].trim()};
}
export async function runCloud(text:string,signal:AbortSignal):Promise<string|null>{
 const request=cloudRequest(text);
 if(!request&&!/^bulut (?:görevi durumu|görevini iptal et)$/iu.test(text.trim()))return null;
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil. Bulut düğmesinden kendi HTTPS sunucunu bağla.';
 try{
  if(!request){
   if(!lastJob)return 'Bu oturumda bulut görevi yok.';
   const cancel=/iptal/iu.test(text);
   const r=await call(c,'/v1/dnz/jobs/'+lastJob+(cancel?'/cancel':''),signal,cancel?{}:undefined) as Job;
   return report(r);
  }
  const r=await call(c,'/v1/dnz/jobs',signal,{...request,request_id:crypto.randomUUID()}) as Job;
  if(!/^[a-f0-9]{32}$/.test(r.id))return 'Sunucu geçerli görev kimliği vermedi.';
  lastJob=r.id;
  return 'Bulut görevi oluşturuldu. '+report(r)+' Sonucu almak için bulut görevi durumu de.';
 }catch{return 'Bulut işlemi doğrulanamadı. Bağlantıyı kontrol et; işlemi tamamlanmış saymıyorum.';}
}
type Job={id:string;status:string;result?:string;error?:string};
let lastJob='';
function report(j:Job){return 'Durum: '+({queued:'sırada',running:'çalışıyor',completed:'tamamlandı',failed:'başarısız',cancelled:'iptal edildi'}[j.status]||'bilinmiyor')+'. '+(typeof j.result==='string'?j.result.slice(0,18000):typeof j.error==='string'?j.error.slice(0,500):'');}
