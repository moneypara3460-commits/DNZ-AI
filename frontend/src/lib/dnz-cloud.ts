import { invoke } from '@tauri-apps/api/core';

/** Explicit opt-in, single-owner HTTPS worker. Token lives only in memory, not logs/storage. */
type Connection={origin:string;token:string};
let connection:Connection|null=null;
export function cloudOrigin(raw:string):string|null{
 try{const u=new URL(raw.trim());return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname)?u.origin:null;}catch{return null;}
}
export function cloudConnected(){return connection!==null;}
export function disconnectCloud(){connection=null;lastJob='';}
async function call(c:Connection,path:string,signal:AbortSignal,body?:object):Promise<unknown>{
 const response=await fetch(c.origin+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+c.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
export async function connectCloud(raw:string,token:string,signal:AbortSignal):Promise<boolean>{
 const origin=cloudOrigin(raw);
 if(!origin||!/^[A-Za-z0-9_-]{32,128}$/.test(token))return false;
 const c={origin,token};
 try{const r=await call(c,'/v1/dnz/health',signal) as {service?:string};if(r.service!=='dnz-agent-v3')return false;lastJob='';connection=c;return true;}catch{return false;}
}
export function cloudRequest(text:string):{kind:'research'|'code'|'store'|'browser'|'game';prompt:string}|null{
 const t=text.trim();
 if(t.length>500||/şifre|parola|password|otp|cvv|iban|(?:\d[ -]?){9,}/iu.test(t))return null;
 const m=t.match(/^bulutta\s+(araştır|kod yaz|mağaza taslağı hazırla|belge oku|oyun yap)\s*:?\s*(.{2,450})$/iu);
 if(!m)return null;
 return {kind:m[1].toLocaleLowerCase('tr-TR')==='araştır'?'research':m[1].toLocaleLowerCase('tr-TR')==='kod yaz'?'code':m[1].toLocaleLowerCase('tr-TR')==='belge oku'?'browser':m[1].toLocaleLowerCase('tr-TR')==='oyun yap'?'game':'store',prompt:m[2].trim()};
}
export async function runCloud(text:string,signal:AbortSignal):Promise<string|null>{
 const request=cloudRequest(text);
 const save=/^bulut projesini kaydet$/iu.test(text.trim());
 if(!request&&!save&&!/^bulut (?:görevi durumu|görevini iptal et)$/iu.test(text.trim()))return null;
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil. Bulut düğmesinden kendi HTTPS sunucunu bağla.';
 try{
  if(!request){
   if(!lastJob)return 'Bu oturumda bulut görevi yok.';
   const cancel=/iptal/iu.test(text);
   const r=await call(c,'/v1/dnz/jobs/'+lastJob+(cancel?'/cancel':''),signal,cancel?{}:undefined) as Job;
   if(save){
    if(r.kind!=='game'||r.status!=='completed'||typeof r.result!=='string')return 'Tamamlanmış bulut oyun projesi yok.';
    const artifact=await verifyGameArtifact(r.result);
    if(!artifact||signal.aborted)return 'Bulut proje içeriği doğrulanamadı.';
    const saved=await invoke<{ok?:boolean;said?:string}>('plugin:ultroncommand|run',{action:'agentsave',lang:'tr-TR',text:JSON.stringify({kind:'game',content:artifact.content})});
    return saved.ok?(saved.said||'Proje kaydedildi.')+' HTML prototip; APK değil.':saved.said||'Proje kaydedilemedi.';
   }
   return report(r);
  }
  const r=await call(c,'/v1/dnz/jobs',signal,{...request,request_id:crypto.randomUUID()}) as Job;
  if(!/^[a-f0-9]{32}$/.test(r.id))return 'Sunucu geçerli görev kimliği vermedi.';
  lastJob=r.id;
  return 'Bulut görevi oluşturuldu. '+report(r)+' Sonucu almak için bulut görevi durumu de.';
 }catch{return 'Bulut işlemi doğrulanamadı. Bağlantıyı kontrol et; işlemi tamamlanmış saymıyorum.';}
}
type Job={id:string;kind?:string;status:string;result?:string;error?:string};
let lastJob='';
export async function verifyGameArtifact(raw:string):Promise<{content:string;title:string}|null>{
 try{
 const a=JSON.parse(raw);
 if(a.format!=='dnz-game-v1'||a.name!=='dnz-game.html'||typeof a.content!=='string'||typeof a.title!=='string'||a.title.length>50||!a.content.startsWith('<!doctype html>')||!a.content.includes("connect-src 'none'")||!(/^[a-f0-9]{64}$/.test(a.sha256)))return null;
 const bytes=new TextEncoder().encode(a.content);if(bytes.length>16000)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return hash===a.sha256?{content:a.content,title:a.title}:null;
 }catch{return null;}
}
function report(j:Job){if(j.kind==='game'&&j.status==='completed')return 'Durum: tamamlandı. Oyun prototipi sunucuda hazır. Cihaza almak için bulut projesini kaydet de.';return 'Durum: '+({queued:'sırada',running:'çalışıyor',completed:'tamamlandı',failed:'başarısız',cancelled:'iptal edildi'}[j.status]||'bilinmiyor')+'. '+(typeof j.result==='string'?j.result.slice(0,18000):typeof j.error==='string'?j.error.slice(0,500):'');}
