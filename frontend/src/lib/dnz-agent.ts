import { invoke } from '@tauri-apps/api/core';
import { draftWithConfiguredBrains, draftPythonWithPhone, draftAndroidWithPhone, groundedPlan, requestedProvider, askConfiguredProvider } from './dnz-router';
import { pairedPcStatus } from './phone';
import { utilityRequest,utilityHtml,capabilityText } from './dnz-jarvis';
import { runCloud, runEngineer, cloudConnected, submitPhonePython, submitPhoneAndroid } from './dnz-cloud';
import { executeTaskPlan, parseCommand, type Command, type TaskPlan } from './commands';

const SAFE = new Set(['torch','volume','battery','louder','quieter','play','pause','next','previous','open','youtubesearch','mapssearch','websearch']);
const HANDOFF = new Set(['open','youtubesearch','mapssearch','websearch']);
const SENSITIVE = /şifre|parola|password|otp|cvv|iban|kredi kartı|(?:\d[ -]?){9,}/iu;
const UNSUPPORTED = /(?:google play|play console|mağazaya|yayınla|yayımla|apk oluştur|aab oluştur|yükle|(?:apk|uygulama|dosya|program)\s+indir|sil|gönder|satın al|ödeme yap|hesabıma gir)/iu;

export function stripDnz(text: string): string {
  return text.trim().replace(/^(?:dnz(?:\s*(?:ai|ay|ey ay))?|deniz)[,:\s]+/iu,'').replace(/^lütfen\s+/iu,'').trim();
}
export function naturalPhonePlan(input: string): TaskPlan | null {
  const text = stripDnz(input).replace(/[.!?]+$/,'');
  if (text.length > 300 || SENSITIVE.test(text) || UNSUPPORTED.test(text)) return null;
  const parts = text.replace(/^önce\s+/iu,'').split(/\s+(?:ve sonra|ardından|sonra|ve)\s+|;\s*/iu);
  if (parts.length > 5) return null;
  const commands: Command[] = [];
  for (const part of parts) {
    let c = parseCommand(part);
    const p = part.toLocaleLowerCase('tr-TR');
    if (/^(?:biraz ışık lazım|çok karanlık|ortamı aydınlat|ışığı aç)$/iu.test(p)) c = {action:'torch',number:1};
    else if (/^(?:ışığı kapat|feneri söndür)$/iu.test(p)) c = {action:'torch',number:0};
    else if (/^(?:sesi yarıya (?:indir|getir|ayarla)|sesi yarım yap)$/iu.test(p)) c = {action:'volume',number:50};
    else if (/^(?:telefonun şarjı kaç|şarjım ne kadar|pilim ne kadar|ne kadar şarjım kaldı)$/iu.test(p)) c = {action:'battery'};
    else if (/^whatsapp(?:['’]?ı|['’]?i|['’]?a)?(?: uygulamasını)? aç$/iu.test(p)) c = {action:'open',text:'WhatsApp'};
    else if (/^(?:galeri(?:yi)?|fotoğraflar(?:ı)?)(?: uygulamasını)? aç$/iu.test(p)) c = {action:'open',text:'Fotoğraflar'};
    else {
      const yt = part.match(/^youtube(?:'da|’da|da| da|'a|’a|a)?\s+(?:gir\s+)?(.{2,90}?)\s+(?:şarkısını\s+|videosunu\s+)?(?:bul|ara|aç|oynat|çal)$/iu);
      if (yt) c = {action:'youtubesearch',text:yt[1].trim()};
    }
    if (!c || !SAFE.has(c.action)) return null;
    commands.push(c);
  }
  if (commands.slice(0,-1).some(c => HANDOFF.has(c.action))) return null;
  return {commands};
}
export function artifactRequest(input: string): {kind:'game'|'code'|'export'|'status'; text:string} | null {
  const t = stripDnz(input).replace(/[.!?]+$/,'');
  if (/^(?:son (?:projeyi|dosyayı) (?:paylaş|dışa aktar)|projeyi dışa aktar)$/iu.test(t)) return {kind:'export',text:''};
  if (/^(?:son proje durumu|projem ne durumda|son dosya durumu)$/iu.test(t)) return {kind:'status',text:''};
  if (SENSITIVE.test(t) || t.length > 500) return null;
  if (/\boyun(?:u|unu|lar)?\b/iu.test(t) && /\b(?:yap|geliştir|oluştur|tasarla)\b/iu.test(t)) return {kind:'game',text:t};
  if (/^(?:bana\s+)?(?:kod yaz|kod oluştur|kaynak kod yaz)\s*:\s*.+$/iu.test(t)) return {kind:'code',text:t.replace(/^.*?:\s*/u,'')};
  return null;
}
export function gameTheme(text: string): {title:string; palette:string; speed:number} {
  if (/korku|gerilim|karanlık/iu.test(text)) return {title:'Karanlık Koridor',palette:'#fb7185',speed:3.8};
  if (/uzay|galaksi/iu.test(text)) return {title:'Galaksi Kaçışı',palette:'#67e8f9',speed:3.4};
  return {title:'DNZ Neon Kaçış',palette:'#a78bfa',speed:3};
}
/** Fixed offline game engine, no user strings inserted into JavaScript, no external assets. */
export function generateGame(request: string): string {
  const theme = gameTheme(request);
  return '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><title>'+theme.title+'</title><style>*{box-sizing:border-box}body{margin:0;background:#070b18;color:white;font:16px system-ui;display:grid;place-items:center;min-height:100dvh;touch-action:none}main{width:min(100%,480px);padding:12px}canvas{width:100%;height:auto;border:1px solid #334155;border-radius:16px;background:#111827;touch-action:none}button{width:100%;padding:14px;border:0;border-radius:12px;background:'+theme.palette+';color:#111827;font-weight:bold}p{color:#cbd5e1}</style><main><h1>'+theme.title+'</h1><p>Parmağınla hareket et, engellerden kaç, yıldızları topla.</p><canvas width="360" height="500" aria-label="Oyun alanı"></canvas><p id="score" aria-live="polite">Puan: 0</p><button id="restart">Başlat / Yeniden oyna</button></main><script>'+
  '(()=>{const c=document.querySelector("canvas"),g=c.getContext("2d"),score=document.querySelector("#score");let x=180,target=180,items=[],points=0,frame=0,alive=false,last=0,acc=0;const hue="'+theme.palette+'",base='+theme.speed+';function reset(){x=target=180;items=[];points=frame=acc=0;alive=true;score.textContent="Puan: 0";}document.querySelector("#restart").onclick=reset;function move(e){const r=c.getBoundingClientRect();target=Math.max(16,Math.min(344,(e.clientX-r.left)*360/r.width));}c.addEventListener("pointerdown",e=>{c.setPointerCapture(e.pointerId);move(e)});c.addEventListener("pointermove",e=>{if(e.buttons||e.pointerType==="touch")move(e)});window.addEventListener("keydown",e=>{if(e.key==="ArrowLeft")target=Math.max(16,target-32);if(e.key==="ArrowRight")target=Math.min(344,target+32);if(e.key==="Enter")reset()});function tick(t){const dt=Math.min(2,(t-last)/16.67||1);last=t;g.fillStyle="#0b1020";g.fillRect(0,0,360,500);for(let i=0;i<45;i++){g.fillStyle=i%4===0?hue:"#334155";g.fillRect((i*89)%360,(i*47+frame*.3)%500,2,2)}if(alive){frame+=dt;acc+=dt;x+=(target-x)*Math.min(1,.19*dt);if(acc>Math.max(14,42-frame/220)){acc=0;items.push({x:18+Math.random()*324,y:-20,good:Math.random()<.28})}for(const a of items){a.y+=(base+Math.min(5,frame/650))*dt;if(Math.abs(a.x-x)<23&&Math.abs(a.y-445)<25){if(a.good){points+=10;a.y=600}else alive=false}}items=items.filter(a=>a.y<530);points+=dt*.04;score.textContent="Puan: "+Math.floor(points)+(alive?"":" • Oyun bitti")}for(const a of items){g.fillStyle=a.good?"#facc15":"#f43f5e";g.beginPath();g.arc(a.x,a.y,a.good?9:15,0,Math.PI*2);g.fill()}g.fillStyle=hue;g.beginPath();g.moveTo(x,427);g.lineTo(x-15,462);g.lineTo(x+15,462);g.closePath();g.fill();if(!alive){g.fillStyle="#020617b9";g.fillRect(0,195,360,90);g.fillStyle="white";g.font="bold 22px system-ui";g.textAlign="center";g.fillText(frame?"Tekrar dene!":"Başlat düğmesine bas",180,245)}requestAnimationFrame(tick)}requestAnimationFrame(tick)})();</script></html>';
}
async function generateCode(request:string,signal:AbortSignal):Promise<string|null>{
  const result=await draftWithConfiguredBrains(request,signal);
  return result?("Model: "+result.source+"\nTest edilmemiş kaynak kod taslağı:\n"+result.text):null;
}
export async function runAgent(input:string, signal:AbortSignal):Promise<string|null> {
  const clean=stripDnz(input);
  const phoneAndroid=clean.match(/^telefon modeliyle android uygulaması oluştur\s*:\s*(.{2,400})$/iu);
  if(phoneAndroid){
    if(!cloudConnected())return 'Önce Bulut bağlantısını doğrula.';
    const draft=await draftAndroidWithPhone(phoneAndroid[1].trim(),signal);
    if(!draft.source||signal.aborted)return draft.attempts+' model denemesinde geçerli hesaplama uygulaması tasarımı alınamadı. APK oluşturulmadı.';
    return submitPhoneAndroid(draft.source,signal);
  }
  const phonePython=clean.match(/^telefon modeliyle python projesi oluştur\s*:\s*(.{2,400})$/iu);
  if(phonePython){
    if(!cloudConnected())return 'Önce Bulut bağlantısını doğrula.';
    const draft=await draftPythonWithPhone(phonePython[1].trim(),signal);
    if(!draft.source||signal.aborted){
      if(draft.reason==='no_models')return 'Kullanılabilir ücretsiz model bulunamadı. Ayarlardan ücretsiz model bağlantısını veya Gemma durumunu kontrol et.';
      if(draft.reason==='aborted')return 'Kaynak üretimi iptal edildi veya istek desteklenmiyor.';
      return draft.attempts+' model denemesi: '+(draft.reason==='invalid_response'?'Geçerli Python proje biçimi alınamadı.':'Model bağlantısı veya yanıt süresi başarısız.')+' GitHub projesi oluşturulmadı.';
    }
    return submitPhonePython(draft.source,signal);
  }
  if(/^bilgisayar bağlantı durumu[.!]?$/iu.test(clean))return pairedPcStatus(signal);
  if(/^türkçe ses testi[.!]?$/iu.test(clean))return 'Merhaba, ben DNZ AI. Bugün birlikte yeni bir şeyler geliştirebiliriz. Bu, cihazındaki Türkçe ses motorunun deneme cümlesidir.';
  if(/^sistem yetenekleri[.!]?$/iu.test(clean))return capabilityText();
  const utility=utilityRequest(clean);
  if(utility){
    if(signal.aborted)return null;
    try{
      const r=await invoke<{said?:string;ok?:boolean}>('plugin:ultroncommand|run',{action:'agentsave',text:JSON.stringify({kind:'app',content:utilityHtml(utility)}),lang:'tr-TR'});
      return r.ok?'Çevrimdışı HTML uygulama prototipi kaydedildi. Son projeyi paylaş komutuyla açabilirsin. APK değil; cihaz çalışma testi yapılmadı.':r.said||'Dosya kaydedilemedi.';
    }catch{return 'Uygulama dosyası kaydedilemedi.';}
  }
  if(/^(?:varsayılan asistan (?:ol|ayarları)|asistan rolünü aç|sistem asistanı ol)[.!]*$/iu.test(clean)){
    const r=await invoke<{said?:string}>('plugin:ultroncommand|run',{action:'assistantrole',lang:'tr-TR'}).catch(()=>null);
    return r?.said||'Asistan seçim ekranı açılamadı.';
  }
  const provider=requestedProvider(clean);
  if(provider){
    const reply=await askConfiguredProvider(provider.provider,provider.question,signal);
    if(reply)return provider.provider+' API yanıtı: '+reply;
    if(signal.aborted)return null;
    return provider.provider+' API bağlantısı hazır değil veya yanıt alınamadı. Ayarlarda ilgili modeli etkinleştirmen gerekir. Bu, ChatGPT veya Claude uygulamasına mesaj göndermez.';
  }
  const share=clean.match(/^(?:chatgpt(?:'ye|’ye|ye|ye\s+)|chat gpt(?:'ye|’ye|ye)?)\s*(?:şunu\s+)?(?:sor|yaz)\s*:\s*(.{2,280})$/iu);
  if(share&&!SENSITIVE.test(share[1])&&!signal.aborted){
    const r=await invoke<{said?:string}>('plugin:ultroncommand|run',{action:'sharedraft',text:share[1],lang:'tr-TR'}).catch(()=>null);
    return r?.said||'Paylaşım taslağı açılamadı.';
  }
  const game=artifactRequest(clean);
  const automaticGame=cloudConnected()&&game?.kind==='game'&&!/^(?:bulutta\s|godot\s|3d\s|github)/iu.test(clean);
  const remote=await runCloud(clean,signal,false);
  if(remote!==null)return remote;
  const local=naturalPhonePlan(clean);
  if(local)return executeTaskPlan(local,signal);
  if(cloudConnected()&&!UNSUPPORTED.test(clean)&&!SENSITIVE.test(clean)){
    const result=await runEngineer(clean,signal);
    if(result!==null)return result;
  }
  if(automaticGame){const legacy=await runCloud(clean,signal,true);if(legacy!==null)return legacy;}
  const request=artifactRequest(input);
  if(request){
    try {
      if(signal.aborted)return null;
      if(request.kind==='export'||request.kind==='status'){
        const r=await invoke<{said?:string}>('plugin:ultroncommand|run',{action:request.kind==='export'?'agentexport':'agentstatus',lang:'tr-TR'});
        return r.said||'Proje işlemi tamamlanmadı.';
      }
      const content=request.kind==='game'?generateGame(request.text):await generateCode(request.text,signal);
      if(signal.aborted)return null;
      if(!content)return 'Kod taslağı oluşturulamadı. Gemma veya ayarlarda etkinleştirilen çevrimiçi modelin bağlantısını kontrol et.';
      const r=await invoke<{said?:string;ok?:boolean}>('plugin:ultroncommand|run',{action:'agentsave',text:JSON.stringify({kind:request.kind,content}),lang:'tr-TR'});
      if(!r.ok)return r.said||'Dosya kaydedilemedi.';
      return (r.said||'Dosya kaydedildi.')+(request.kind==='game'?' Bu çevrimdışı HTML mini oyun prototipidir, APK/AAB değildir.':' Bu kaynak kod taslağı çalıştırılmadı ve test edilmedi.')+' Dışa aktarmak için son projeyi paylaş de.'+(/play console|google play|mağaza/iu.test(input)?' Play Console yüklemesi yapılmadı.':'');
    }catch{return 'Proje işlemi tamamlanmadı. Kaydedildiğini doğrulayamadım.';}
  }
  const plan=naturalPhonePlan(input)??await groundedPlan(clean,signal);
  return plan?executeTaskPlan(plan,signal):null;
}
