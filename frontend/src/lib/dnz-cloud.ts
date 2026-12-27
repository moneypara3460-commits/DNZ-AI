import { invoke } from '@tauri-apps/api/core';

/** Explicit opt-in, single-owner HTTPS worker. Token lives only in memory, not logs/storage. */
type Connection={origin:string;token:string};
let connection:Connection|null=null;
export function cloudOrigin(raw:string):string|null{
 try{const u=new URL(raw.trim());return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname)?u.origin:null;}catch{return null;}
}
export function cloudConnected(){return connection!==null;}
export function disconnectCloud(){connection=null;lastJob='';}
async function call(c:Connection,path:string,signal:AbortSignal,body?:object,timeoutMs=15000):Promise<unknown>{
 const response=await fetch(c.origin+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+c.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)])});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
export async function connectCloud(raw:string,token:string,signal:AbortSignal):Promise<boolean>{
 const origin=cloudOrigin(raw);
 if(!origin||!/^[A-Za-z0-9_-]{32,128}$/.test(token))return false;
 const c={origin,token};
 try{const r=await call(c,'/v1/dnz/health',signal,undefined,70000) as {service?:string};if(r.service!=='dnz-agent-v3')return false;lastJob='';connection=c;return true;}catch{return false;}
}
export function cloudRequest(text:string):{kind:'research'|'code'|'store'|'browser'|'game'|'godot'|'github_status'|'github_branch'|'github_build'|'github_repair'|'github_projects'|'documents'|'model_status'|'github_repair_status';prompt:string}|null{
 const t=text.trim();
 const proof=t.match(/^github onarım sonucu\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(proof)return {kind:'github_repair_status',prompt:proof[1].toLowerCase()};
 const repair=t.match(/^github (?:hatayı düzelt|projeyi onar)\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(repair)return {kind:'github_repair',prompt:repair[1].toLowerCase()};
 const build=t.match(/^github derleme durumu\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(build)return {kind:'github_build',prompt:build[1].toLowerCase()};
 if(t.length>500||/şifre|parola|password|otp|cvv|iban|(?:\d[ -]?){9,}/iu.test(t))return null;
 if(/^github projelerim$/iu.test(t))return {kind:'github_projects',prompt:'list'};
 if(/^bulut model durumu$/iu.test(t))return {kind:'model_status',prompt:'status'};
 const docs=t.match(/^bulutta belgeleri karşılaştır\s*:\s*(.{2,450})$/iu);
 if(docs)return {kind:'documents',prompt:docs[1].trim()};
 if(/^github (?:depo durumu|bağlantı durumu)$/iu.test(t))return {kind:'github_status',prompt:'status'};
 const git=t.match(/^github(?:'da|’da|da)\s+(?:yeni dal oluştur|godot projesi oluştur)\s*:\s*(.{2,400})$/iu);
 if(git)return {kind:'github_branch',prompt:git[1].trim()};
 const godot=t.match(/^(?:bulutta\s+)?(?:godot|3d)\s+oyun\s+(?:yap|oluştur|geliştir)\s*:\s*(.{2,400})$/iu);
 if(godot)return {kind:'godot',prompt:godot[1].trim()};
 const m=t.match(/^bulutta\s+(araştır|kod yaz|mağaza taslağı hazırla|belge oku|oyun yap)\s*:?\s*(.{2,450})$/iu);
 if(!m)return null;
 return {kind:m[1].toLocaleLowerCase('tr-TR')==='araştır'?'research':m[1].toLocaleLowerCase('tr-TR')==='kod yaz'?'code':m[1].toLocaleLowerCase('tr-TR')==='belge oku'?'browser':m[1].toLocaleLowerCase('tr-TR')==='oyun yap'?'game':'store',prompt:m[2].trim()};
}
export async function runCloud(text:string,signal:AbortSignal,automaticGame=false):Promise<string|null>{
 const request=automaticGame?{kind:"game" as const,prompt:text.trim().slice(0,450)}:cloudRequest(text);
 const save=/^bulut projesini kaydet$/iu.test(text.trim());
 const history=/^bulut görev geçmişi$/iu.test(text.trim());
 const resume=text.trim().match(/^bulut görevini aç\s*:\s*([a-f0-9]{32})$/iu);
 if(!request&&!save&&!history&&!resume&&!/^bulut (?:görevi durumu|görevini iptal et)$/iu.test(text.trim()))return null;
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil. Bulut düğmesinden kendi HTTPS sunucunu bağla.';
 try{
  if(history){
   const h=await call(c,'/v1/dnz/jobs',signal) as {jobs:Job[]};
   if(!Array.isArray(h.jobs))return 'Görev geçmişi doğrulanamadı.';
   const jobs=h.jobs.slice(0,10).filter(j=>/^[a-f0-9]{32}$/.test(j.id));
   if(!jobs.length)return 'Sunucuda kayıtlı görev yok.';
   return jobs.map(j=>j.kind+' | '+report(j)+' | '+j.id).join('\n')+'\nAçmak için: Bulut görevini aç: görev kimliği';
  }
  if(resume){
   const id=resume[1].toLowerCase();const row=await call(c,'/v1/dnz/jobs/'+id,signal) as Job;
   if(row.id!==id)return 'Görev kimliği uyuşmadı.';
   lastJob=id;return report(row);
  }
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
  if(request.kind==='game')return finishGame(c,r,signal);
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
export function report(j:Job){
 if(j.status==='completed'&&j.kind==='github_repair_status'&&typeof j.result==='string'){
  try{
   const r=JSON.parse(j.result);
   if(r.repair_status==='verified_ci')return 'Onarılan kaynak ve derleme doğrulandı. Gerçek telefon testi henüz yapılmadı.'+(typeof r.apk_url==='string'?' İndirme: '+r.apk_url:'');
   if(r.repair_status==='running')return 'Onarım adayı derleniyor. Başarı henüz doğrulanmadı.';
   return 'Onarım sonucu doğrulanmadı. Durum: '+String(r.repair_status);
  }catch{return 'Onarım sonucu okunamadı.';}
 }
 if(j.status==='completed'&&typeof j.result==='string'&&(j.kind==='github_projects'||j.kind==='model_status')){
  try{const r=JSON.parse(j.result);
   if(j.kind==='model_status')return r.configured?'Bulut modeli yapılandırıldı: '+r.provider+' / '+r.model+'. Canlı yanıt testi yapılmadı.':'Bulut modeli henüz yapılandırılmamış.';
   if(!Array.isArray(r.projects))return 'Proje listesi doğrulanamadı.';
   return (r.projects.length?r.projects.map((p:{branch:string})=>p.branch).join('\n'):'GitHub projesi bulunamadı.')+(r.partial?'\nListe kısmi.':'')+'\nGitHub derleme durumu: dal adı komutuyla APK durumunu öğren.';
  }catch{return 'Sonuç okunamadı.';}
 }
 if(j.status==='completed'&&typeof j.result==='string'&&(j.kind==='github_build'||j.kind==='github_repair')){
  try{
   const r=JSON.parse(j.result);
   if(j.kind==='github_repair'){
    if(r.repair_status==='candidate_created'||r.repair_status==='candidate_exists')return 'Onarım adayı: '+r.candidate_branch+'. Orijinal dal değiştirilmedi. Orijinal dal için GitHub onarım sonucu komutuyla doğrula.';
    return 'Onarım uygulanmadı. '+(r.reason==='verified_ci'?'Proje zaten derleme testini geçmiş.':r.reason==='unknown_source_fault'?'Bilinen kaynak hatası bulunamadı.': 'Neden: '+String(r.reason));
   }
   const labels:Record<string,string>={verified_ci:'Derleme başarılı, test APK hazır.',running:'Derleme devam ediyor.',failed:'Derleme başarısız.',actions_read_unavailable:'GitHub Actions okuma izni eksik veya kaynak erişilemiyor.',not_found:'Bu commit için derleme bulunamadı.',artifact_missing:'APK paketi bulunamadı.'};
   return (labels[r.build_status]||'Derleme doğrulanamadı.')+' Dal: '+String(r.branch)+(r.build_status==='verified_ci'?' Cihaz testi ayrıca gerekir.':'')+(typeof r.apk_url==='string'?' İndirme: '+r.apk_url:'');
  }catch{return 'GitHub sonucu okunamadı.';}
 }if(j.kind==='godot'&&j.status==='completed'&&typeof j.result==='string'){try{const p=JSON.parse(j.result);return 'Godot 3D kaynak projesi oluşturuldu: '+Object.keys(p.files).join(', ')+'. GitHub\'da Godot projesi oluştur: ... komutuyla yetkili depoya kaydedebilirsin. Bu isteğin cihaz testi yapılmadı.';}catch{return 'Godot kaynak sonucu okunamadı.';}}if(j.kind==='game'&&j.status==='completed')return 'Durum: tamamlandı. Oyun prototipi sunucuda hazır. Cihaza almak için bulut projesini kaydet de.';return 'Durum: '+({queued:'sırada',running:'çalışıyor',completed:'tamamlandı',failed:'başarısız',cancelled:'iptal edildi'}[j.status]||'bilinmiyor')+'. '+(typeof j.result==='string'?j.result.slice(0,18000):typeof j.error==='string'?j.error.slice(0,500):'');}

async function finishGame(c:Connection,initial:Job,signal:AbortSignal):Promise<string>{
 let row=initial;
 const bounded=AbortSignal.any([signal,AbortSignal.timeout(90000)]);
 try{
  while(row.status==='queued'||row.status==='running'){
   bounded.throwIfAborted();
   await new Promise<void>((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(Error('aborted'));};
    const timer=setTimeout(()=>{bounded.removeEventListener('abort',abort);resolve();},1200);
    bounded.addEventListener('abort',abort,{once:true});
    if(bounded.aborted)abort();
   });
   if(connection!==c)return 'Bulut bağlantısı değişti. Dosya kaydedilmedi.';
   row=await call(c,'/v1/dnz/jobs/'+initial.id,bounded) as Job;
   if(row.id!==initial.id||row.kind!=='game')return 'Görev kimliği uyuşmadı.';
  }
  if(row.status!=='completed'||typeof row.result!=='string')return report(row);
  const a=await verifyGameArtifact(row.result);
  if(!a||bounded.aborted||connection!==c)return 'Proje bütünlüğü doğrulanamadı.';
  const proof=JSON.parse(row.result);
  if(!Array.isArray(proof.stages)||!proof.stages.includes('runtime_test')||proof.store_preflight?.status!=='not_uploaded')return 'Sunucu çalışma testi kanıtı vermedi.';
  const saved=await invoke<{ok?:boolean;said?:string}>('plugin:ultroncommand|run',{action:'agentsave',lang:'tr-TR',text:JSON.stringify({kind:'game',content:a.content})});
  return saved.ok?'Oyun prototipi üretildi, çalışma testi sunucuda geçti, dosya telefona kaydedildi. '+a.title+'. HTML prototipidir; mağazaya yüklenmedi.':saved.said||'Telefon dosyayı kaydedemedi.';
 }catch{return 'Görev sunucuya iletildi ancak bu oturumda sonuca ulaşılamadı. Bulut görevi durumu ile kontrol edebilirsin.';}
}
