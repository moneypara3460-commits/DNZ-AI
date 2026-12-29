import {readReceipts,rememberReceipt} from './dnz-receipts';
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
 try{const r=await call(c,'/v1/dnz/health',signal,undefined,70000) as {service?:string};if(r.service!=='dnz-agent-v3')return false;lastJob=readReceipts(origin)[0]?.id||'';connection=c;return true;}catch{return false;}
}
export function cloudRequest(text:string):{kind:'research'|'code'|'store'|'browser'|'game'|'godot'|'github_status'|'github_branch'|'github_build'|'github_repair'|'github_projects'|'documents'|'model_status'|'github_repair_status'|'app'|'web_search'|'play_status'|'model_probe'|'github_inspect'|'python_project'|'python_status'|'python_repair'|'python_repair_status'|'android_status'|'research_pro'|'research_code'|'download_pro';prompt:string}|null{
 const t=text.trim();
 const apk=t.match(/^github android derleme durumu\s*:\s*(dnz\/app-[a-f0-9]{16})$/iu);
 if(apk)return {kind:'android_status',prompt:apk[1].toLowerCase()};
 const pyRepairStatus=t.match(/^github python onarım sonucu\s*:\s*(dnz\/python-[a-f0-9]{16})$/iu);
 if(pyRepairStatus)return {kind:'python_repair_status',prompt:pyRepairStatus[1].toLowerCase()};
 const pyRepair=t.match(/^github python projesini onar\s*:\s*(dnz\/python-[a-f0-9]{16})$/iu);
 if(pyRepair)return {kind:'python_repair',prompt:pyRepair[1].toLowerCase()};
 const pyStatus=t.match(/^github python test durumu\s*:\s*(dnz\/python-[a-f0-9]{16})$/iu);
 if(pyStatus)return {kind:'python_status',prompt:pyStatus[1].toLowerCase()};
 const audit=t.match(/^github projeyi denetle\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(audit)return {kind:'github_inspect',prompt:audit[1].toLowerCase()};
 const proof=t.match(/^github onarım sonucu\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(proof)return {kind:'github_repair_status',prompt:proof[1].toLowerCase()};
 const repair=t.match(/^github (?:hatayı düzelt|projeyi onar)\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(repair)return {kind:'github_repair',prompt:repair[1].toLowerCase()};
 const build=t.match(/^github derleme durumu\s*:\s*(dnz\/generated-[a-f0-9]{16})$/iu);
 if(build)return {kind:'github_build',prompt:build[1].toLowerCase()};
 if(t.length>500||/şifre|parola|password|otp|cvv|iban|(?:\d[ -]?){9,}/iu.test(t))return null;
 if(/^play console bağlantı durumu$/iu.test(t))return {kind:'play_status',prompt:'status'};
 if(/^bulut modelini dene$/iu.test(t))return {kind:'model_probe',prompt:'test'};
 const download=t.match(/^bulutta belge indir\s*:\s*(https:\/\/[^\s]{2,430})$/iu);
 if(download)return {kind:'download_pro',prompt:download[1]};
 const report=t.match(/^ayrıntılı araştır\s*:\s*(.{2,220})$/iu);
 if(report)return {kind:'research_pro',prompt:report[1].trim()};
 const draft=t.match(/^araştırarak kod taslağı hazırla\s*:\s*(.{2,220})$/iu);
 if(draft)return {kind:'research_code',prompt:draft[1].trim()};
 const web=t.match(/^[iİıI]nternette araştır\s*:\s*(.{2,250})$/iu);
 if(web)return {kind:'web_search',prompt:web[1].trim()};
 const app=t.match(/^bulutta uygulama yap\s*:\s*(.{2,400})$/iu);
 if(app)return {kind:'app',prompt:app[1].trim()};
 if(/^github projelerim$/iu.test(t))return {kind:'github_projects',prompt:'list'};
 if(/^bulut model durumu$/iu.test(t))return {kind:'model_status',prompt:'status'};
 const docs=t.match(/^bulutta belgeleri karşılaştır\s*:\s*(.{2,450})$/iu);
 if(docs)return {kind:'documents',prompt:docs[1].trim()};
 if(/^github (?:depo durumu|bağlantı durumu)$/iu.test(t))return {kind:'github_status',prompt:'status'};
 const python=t.match(/^github(?:'da|’da|da)\s+python projesi oluştur\s*:\s*(.{2,400})$/iu);
 if(python)return {kind:'python_project',prompt:python[1].trim()};
 const git=t.match(/^github(?:'da|’da|da)\s+(?:yeni dal oluştur|godot projesi oluştur)\s*:\s*(.{2,400})$/iu);
 if(git)return {kind:'github_branch',prompt:git[1].trim()};
 const godot=t.match(/^(?:bulutta\s+)?(?:godot|3d)\s+oyun\s+(?:yap|oluştur|geliştir)\s*:\s*(.{2,400})$/iu);
 if(godot)return {kind:'godot',prompt:godot[1].trim()};
 const m=t.match(/^bulutta\s+(araştır|kod yaz|mağaza taslağı hazırla|belge oku|oyun yap)\s*:?\s*(.{2,450})$/iu);
 if(!m)return null;
 return {kind:m[1].toLocaleLowerCase('tr-TR')==='araştır'?'research':m[1].toLocaleLowerCase('tr-TR')==='kod yaz'?'code':m[1].toLocaleLowerCase('tr-TR')==='belge oku'?'browser':m[1].toLocaleLowerCase('tr-TR')==='oyun yap'?'game':'store',prompt:m[2].trim()};
}
export async function runCloud(text:string,signal:AbortSignal,automaticGame=false):Promise<string|null>{
 const request=cloudRequest(text)??(automaticGame?{kind:"game" as const,prompt:text.trim().slice(0,450)}:null);
 const save=/^bulut projesini kaydet$/iu.test(text.trim());
 const saveDownload=/^bulut belgesini kaydet$/iu.test(text.trim());
 const history=/^bulut görev geçmişi$/iu.test(text.trim());
 const resume=text.trim().match(/^bulut görevini aç\s*:\s*([a-f0-9]{32})$/iu);
 if(!request&&!save&&!saveDownload&&!history&&!resume&&!/^bulut (?:görevi durumu|görevini iptal et)$/iu.test(text.trim()))return null;
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil. Bulut düğmesinden kendi HTTPS sunucunu bağla.';
 try{
  if(history){
   const h=await call(c,'/v1/dnz/jobs',signal) as {jobs:Job[]};
   if(!Array.isArray(h.jobs))return 'Görev geçmişi doğrulanamadı.';
   const jobs=h.jobs.slice(0,10).filter(j=>/^[a-f0-9]{32}$/.test(j.id));
   for(const j of [...jobs].reverse())rememberReceipt(c.origin,j);
   if(!jobs.length){const local=readReceipts(c.origin);return local.length?'Sunucuda kayıt yok. Telefonda önceki görev kimlikleri var (sonuçları doğrulanmadı):\n'+local.map(j=>j.kind+' | '+j.id).join('\n'):'Sunucuda kayıtlı görev yok.';}
   return jobs.map(j=>j.kind+' | '+report(j)+' | '+j.id).join('\n')+'\nAçmak için: Bulut görevini aç: görev kimliği';
  }
  if(resume){
   const id=resume[1].toLowerCase();const row=await call(c,'/v1/dnz/jobs/'+id,signal) as Job;
   if(row.id!==id)return 'Görev kimliği uyuşmadı.';
   lastJob=id;rememberReceipt(c.origin,row);return report(row);
  }
  if(!request){
   if(!lastJob)return 'Bu oturumda bulut görevi yok.';
   const cancel=/iptal/iu.test(text);
   const r=await call(c,'/v1/dnz/jobs/'+lastJob+(cancel?'/cancel':''),signal,cancel?{}:undefined) as Job;
   if(r.id!==lastJob)return 'Görev kimliği uyuşmadı.';
   rememberReceipt(c.origin,r);
   if(saveDownload){
    if(r.kind!=='download_pro'||r.status!=='completed'||typeof r.result!=='string')return 'Tamamlanmış belge indirmesi yok.';
    const content=await verifyDownloadArtifact(r.result);
    if(content===null||signal.aborted||connection!==c)return 'Belge bütünlüğü doğrulanamadı.';
    const saved=await invoke<{ok?:boolean;said?:string}>('plugin:ultroncommand|run',{action:'agentsave',lang:'tr-TR',text:JSON.stringify({kind:'download',content})});
    return saved.ok?(saved.said||'Belge kaydedildi.')+' Çalıştırılmadı.':saved.said||'Belge kaydedilemedi.';
   }
   if(save){
    if((r.kind!=='game'&&r.kind!=='app')||r.status!=='completed'||typeof r.result!=='string')return 'Tamamlanmış bulut projesi yok.';
    const artifact=r.kind==='app'?await verifyAppArtifact(r.result):await verifyGameArtifact(r.result);
    if(!artifact||signal.aborted)return 'Bulut proje içeriği doğrulanamadı.';
    const saved=await invoke<{ok?:boolean;said?:string}>('plugin:ultroncommand|run',{action:'agentsave',lang:'tr-TR',text:JSON.stringify({kind:r.kind,content:artifact.content})});
    return saved.ok?(saved.said||'Proje kaydedildi.')+' HTML prototip; APK değil.':saved.said||'Proje kaydedilemedi.';
   }
   return report(r);
  }
  if(['download_pro','research_pro','research_code'].includes(request.kind)){
   const h=await call(c,'/v1/dnz/health',signal) as {features?:string[]};
   if(!Array.isArray(h.features)||!h.features.includes(request.kind))return 'Sunucu bu V3 özelliğini desteklemiyor. Sunucu sürümünü güncelle.';
   if(signal.aborted||connection!==c)return 'Bulut bağlantısı değişti; görev gönderilmedi.';
  }
  const r=await call(c,'/v1/dnz/jobs',signal,{...request,request_id:crypto.randomUUID()}) as Job;
  if(connection!==c||r.kind!==request.kind||!/^[a-f0-9]{32}$/.test(r.id))return 'Sunucu görev kimliği veya türü doğrulanamadı.';
  lastJob=r.id;rememberReceipt(c.origin,r);
  if(request.kind==='app')return finishGame(c,r,signal,'app');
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
 if(j.kind==='download_pro'&&j.status==='completed'&&typeof j.result==='string'){
  try{const r=JSON.parse(j.result);
   if(r.format!=='dnz-download-v1'||r.executed!==false||!Number.isInteger(r.size)||r.size<1||r.size>65536||!(/^[a-f0-9]{64}$/.test(r.sha256)))return 'İndirme sonucu geçersiz.';
   return 'Teknik dosya sunucuda alındı: '+r.size+' bayt. Sunucunun bildirdiği SHA-256: '+r.sha256+'. Telefona kaydetmek için Bulut belgesini kaydet de. Çalıştırılmadı.';
  }catch{return 'İndirme sonucu okunamadı.';}
 }
 if(j.status==='completed'&&typeof j.result==='string'&&(j.kind==='android_source'||j.kind==='android_status')){
  try{const r=JSON.parse(j.result);
   if(j.kind==='android_source')return 'Android hesaplama uygulaması projesi oluşturuldu: '+r.branch+'. APK henüz doğrulanmadı. GitHub Android derleme durumu: '+r.branch;
   if(r.build_status==='verified_ci')return 'APK derlemesi ve otomatik arayüz mantığı testleri başarılı. Gerçek cihaz testi henüz yapılmadı. İndirme: '+r.apk_url;
   return 'Android derleme durumu: '+String(r.build_status)+(r.run_url?' '+r.run_url:'');
  }catch{return 'Android sonucu okunamadı.';}
 }
 if(j.status==='completed'&&typeof j.result==='string'&&(j.kind==='python_repair'||j.kind==='python_repair_status'||j.kind==='python_source')){
  try{const r=JSON.parse(j.result);
   if(j.kind==='python_source')return 'Telefon modelinin kaynak projesi kaydedildi: '+r.branch+'. İzole test bekleniyor. GitHub Python test durumu: '+r.branch;
   if(r.status==='candidate_created'||r.status==='candidate_exists')return 'Onarım adayı: '+r.candidate_branch+'. Orijinal testler değiştirilmedi. GitHub Python onarım sonucu: '+r.source_branch;
   if(r.status==='generated_tests_passed')return 'Adayın değişmeyen testleri geçti. Bağımsız doğrulama ve yayın yapılmadı. '+(r.evidence_url||'');
   return 'Python onarım durumu: '+String(r.status)+' / '+String(r.reason||'');
  }catch{return 'Python sonucu okunamadı.';}
 }
 if(j.status==='completed'&&typeof j.result==='string'&&(j.kind==='python_project'||j.kind==='python_status')){
  try{const r=JSON.parse(j.result);
   if(j.kind==='python_project')return 'Python kaynak projesi yeni dala kaydedildi: '+r.branch+'. İzole test henüz doğrulanmadı. GitHub Python test durumu: '+r.branch;
   if(r.status==='generated_tests_passed')return 'Üretilen birim testleri ağ erişimi olmayan izole ortamda geçti. Bağımsız işlev doğrulaması ve dağıtım yapılmadı. '+(r.evidence_url||'');
   return 'Python test durumu: '+String(r.status)+(r.run_url?' '+r.run_url:'');
  }catch{return 'Python sonucu okunamadı.';}
 }
 if(j.status==='completed'&&j.kind==='app')return 'Bulut uygulama prototipi hazır. Bulut projesini kaydet komutuyla alabilirsin; cihaz testi yapılmadı.';
 if(j.status==='completed'&&typeof j.result==='string'&&['play_status','model_probe','github_inspect'].includes(j.kind||'')){
  try{const r=JSON.parse(j.result);
   if(j.kind==='play_status')return r.status==='metadata_verified'?'Google Play sürüm bilgisi doğrulandı: '+r.package+' / '+r.version_code+'. Yayın durumu doğrulanmadı.':r.status==='not_configured'?'Google Play yetkili bağlantısı henüz yapılandırılmadı.':'Google Play sürümü veya erişim doğrulanamadı.';
   if(j.kind==='model_probe'){
    const elapsed=Number.isFinite(r.elapsed_ms)&&r.elapsed_ms>=0?' Yanıt süresi: '+r.elapsed_ms+' ms.':'';
    if(r.live_test===true)return 'Bulut modeli canlı yanıt testini geçti: '+r.provider+' / '+r.model+'.'+elapsed;
    const reasons:Record<string,string>={not_configured:'Model ayarları eksik.',authentication:'API kimlik doğrulaması başarısız.',access_denied:'Model erişim izni yok.',model_unavailable:'Model bulunamadı.',rate_or_quota_limit:'İstek veya kota sınırı.',payment_required:'Sağlayıcı ödeme istiyor.',request_rejected:'Sağlayıcı isteği reddetti.',provider_error:'Sağlayıcı hatası.',connection_error:'Bağlantı veya zaman aşımı.',invalid_response:'Geçersiz sağlayıcı yanıtı.',unexpected_reply:'Beklenen doğrulama cevabı gelmedi.',request_failed:'İstek başarısız.'};
    return 'Bulut modeli doğrulanamadı. '+(Object.prototype.hasOwnProperty.call(reasons,r.status)?reasons[r.status]:'Beklenen test cevabı gelmedi.')+elapsed;
   }
   const b=r.initial;
   if(r.repair?.verification?.repair_status==='verified_ci')return 'Onarım adayı doğrulandı. Cihaz testi yapılmadı. '+(r.repair.verification.apk_url||'');
   if(r.repair?.candidate_branch)return 'Onarım adayı: '+r.repair.candidate_branch+'. GitHub onarım sonucu: '+b.branch+' komutuyla kontrol et.';
   if(r.repair)return 'Onarım uygulanmadı: '+String(r.repair.reason);
   return 'Derleme durumu: '+String(b.build_status)+(b.apk_url?' '+b.apk_url:'');
  }catch{return 'Sonuç doğrulanamadı.';}
 }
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

async function finishGame(c:Connection,initial:Job,signal:AbortSignal,kind:'game'|'app'='game'):Promise<string>{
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
   if(row.id!==initial.id||row.kind!==kind)return 'Görev kimliği uyuşmadı.';
   rememberReceipt(c.origin,row);
  }
  if(row.status!=='completed'||typeof row.result!=='string')return report(row);
  const a=kind==='app'?await verifyAppArtifact(row.result):await verifyGameArtifact(row.result);
  if(!a||bounded.aborted||connection!==c)return 'Proje bütünlüğü doğrulanamadı.';
  const proof=JSON.parse(row.result);
  if(!Array.isArray(proof.stages)||!proof.stages.includes('runtime_test')||(kind==='game'?proof.store_preflight?.status!=='not_uploaded':proof.published!==false))return 'Sunucu çalışma testi kanıtı vermedi.';
  const saved=await invoke<{ok?:boolean;said?:string}>('plugin:ultroncommand|run',{action:'agentsave',lang:'tr-TR',text:JSON.stringify({kind,content:a.content})});
  return saved.ok?(kind==='app'?'Hesaplama uygulaması prototipi':'Oyun prototipi')+' üretildi, sunucu çalışma testi geçti, dosya telefona kaydedildi. '+a.title+'. HTML prototipidir; gerçek cihaz testi yapılmadı, mağazaya yüklenmedi.':saved.said||'Telefon dosyayı kaydedemedi.';
 }catch{return 'Görev sunucuya iletildi ancak bu oturumda sonuca ulaşılamadı. Bulut görevi durumu ile kontrol edebilirsin.';}
}

export async function verifyAppArtifact(raw:string):Promise<{content:string;title:string}|null>{
 try{
 const a=JSON.parse(raw);
 if(a.format!=='dnz-app-v1'||a.name!=='dnz-app.html'||typeof a.title!=='string'||a.title.length>50||typeof a.content!=='string'||!a.content.startsWith('<!doctype html>')||!a.content.includes("connect-src 'none'")||!Array.isArray(a.stages)||!a.stages.includes('runtime_test')||a.published!==false||!(/^[a-f0-9]{64}$/.test(a.sha256)))return null;
 const bytes=new TextEncoder().encode(a.content);if(bytes.length>16000)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return hash===a.sha256?{content:a.content,title:a.title}:null;
 }catch{return null;}
}

/** Only explicit phone-generated project requests use this. No model credentials are transferred. */
export async function submitPhonePython(source:string,signal:AbortSignal):Promise<string>{
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil.';
 if(source.length>40000||signal.aborted)return 'Kaynak boyutu geçersiz.';
 try{
  const h=await call(c,'/v1/dnz/health',signal) as {features?:string[]};
  if(!h.features?.includes('python_source'))return 'Sunucu bu kaynak üretim sürümünü desteklemiyor.';
  const r=await call(c,'/v1/dnz/jobs',signal,{kind:'python_source',prompt:source,request_id:crypto.randomUUID()}) as Job;
  if(connection!==c||r.kind!=='python_source'||!(/^[a-f0-9]{32}$/.test(r.id)))return 'Görev doğrulanamadı.';
  lastJob=r.id;rememberReceipt(c.origin,r);
  return 'Telefon modelinin kaynak taslağı güvenli sunucu doğrulamasına iletildi. Bulut görevi durumu komutuyla sonucu öğren.';
 }catch{return 'Kaynak gönderimi doğrulanamadı; otomatik tekrar yapılmadı.';}
}

export async function submitPhoneAndroid(source:string,signal:AbortSignal):Promise<string>{
 const c=connection;
 if(!c)return 'Bulut sunucusu bağlı değil.';
 if(new TextEncoder().encode(source).length>12000||signal.aborted)return 'Tasarım boyutu geçersiz.';
 try{
  const h=await call(c,'/v1/dnz/health',signal) as {features?:string[]};
  if(!h.features?.includes('android_source'))return 'Sunucu Android Builder sürümünü desteklemiyor.';
  if(connection!==c||signal.aborted)return 'Bağlantı değişti.';
  const row=await call(c,'/v1/dnz/jobs',signal,{kind:'android_source',prompt:source,request_id:crypto.randomUUID()}) as Job;
  if(connection!==c||row.kind!=='android_source'||!(/^[a-f0-9]{32}$/.test(row.id)))return 'Görev doğrulanamadı.';
  lastJob=row.id;rememberReceipt(c.origin,row);
  return 'Modelin Android tasarımı doğrulamaya iletildi. Bulut görevi durumu komutuyla sonucu öğren.';
 }catch{return 'Android tasarımı gönderimi doğrulanamadı; otomatik tekrar yapılmadı.';}
}

export async function verifyDownloadArtifact(raw:string):Promise<string|null>{
 try{
  if(raw.length>100000)return null;
  const a=JSON.parse(raw);
  if(a.format!=='dnz-download-v1'||a.name!=='document.txt'||a.executed!==false||!['text/plain','application/json'].includes(a.mime)||!Number.isInteger(a.size)||a.size<1||a.size>65536||typeof a.content_base64!=='string'||!(/^[a-f0-9]{64}$/.test(a.sha256)))return null;
  const bytes=Uint8Array.from(atob(a.content_base64),v=>v.charCodeAt(0));
  if(bytes.length!==a.size)return null;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==a.sha256)return null;
  const content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(content))return null;
  return content;
 }catch{return null;}
}

/** V4 is opt-in via the connected V4 server; no remote write from local device commands. */
export async function runEngineer(text:string,signal:AbortSignal):Promise<string|null>{
 const c=connection;
 if(!c||signal.aborted||text.length<2||text.length>2000||/şifre|parola|password|otp|cvv|iban|kredi kartı|(?:\d[ -]?){9,}/iu.test(text))return null;
 try{
  const h=await call(c,'/v1/dnz/health',signal) as {features?:string[]};
  if(!h.features?.includes('engineer_v4'))return null;
  if(connection!==c||signal.aborted)return null;
  let row=await call(c,'/v1/dnz/jobs',signal,{kind:'engineer_v4',prompt:text,request_id:crypto.randomUUID()}) as Job;
  if(row.kind!=='engineer_v4'||!/^[a-f0-9]{32}$/.test(row.id))return 'V4 görev kimliği doğrulanamadı.';
  const id=row.id;lastJob=id;rememberReceipt(c.origin,row);
  const bounded=AbortSignal.any([signal,AbortSignal.timeout(90000)]);
  while(row.status==='queued'||row.status==='running'){
   if(bounded.aborted||connection!==c)return 'V4 görevi sunucuda kayıtlı. Görev kimliği: '+id;
   await new Promise<void>(resolve=>setTimeout(resolve,1500));
   if(bounded.aborted||connection!==c)return 'V4 görevi sunucuda kayıtlı. Görev kimliği: '+id;
   row=await call(c,'/v1/dnz/jobs/'+id,bounded) as Job;
   if(row.id!==id||row.kind!=='engineer_v4')return 'V4 görev kimliği uyuşmadı.';
   rememberReceipt(c.origin,row);
  }
  return report(row);
 }catch{return 'V4 bağlantısı veya görev sonucu doğrulanamadı. Otomatik yeniden gönderilmedi.';}
}
