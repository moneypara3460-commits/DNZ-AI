/** Fixed offline app templates; user text never becomes executable code. */
export function utilityRequest(input:string):'checklist'|'calculator'|null{
 const t=input.trim();
 if(/^(?:uygulama yap|uygulama oluştur)\s*:\s*(?:görev listesi|yapılacaklar listesi)$/iu.test(t))return 'checklist';
 if(/^(?:uygulama yap|uygulama oluştur)\s*:\s*hesap makinesi$/iu.test(t))return 'calculator';
 return null;
}
export function calculate(a:number,b:number,op:string):number|null{
 if(!Number.isFinite(a)||!Number.isFinite(b))return null;
 const v=op==='+'?a+b:op==='-'?a-b:op==='×'?a*b:op==='÷'&&b!==0?a/b:NaN;
 return Number.isFinite(v)?v:null;
}
export function utilityHtml(kind:'checklist'|'calculator'):string{
 const title=kind==='checklist'?'DNZ Görev Listesi':'DNZ Hesap Makinesi';
 const shell='<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; script-src &apos;unsafe-inline&apos;; connect-src &apos;none&apos;; form-action &apos;none&apos;; base-uri &apos;none&apos;"><title>'+title+'</title><style>body{font:18px system-ui;margin:24px;background:#101827;color:#fff}main{max-width:540px;margin:auto}input,button,select{font:inherit;padding:12px;border-radius:10px;border:1px solid #567;background:#23354a;color:white;max-width:100%;box-sizing:border-box}button{margin:6px 0}li{padding:8px}p{overflow-wrap:anywhere}</style><main><h1>'+title+'</h1>';
 if(kind==='checklist')return shell+'<label for="task">Yeni görev</label><input id="task" maxlength="120"><button id="add">Ekle</button><ul id="list"></ul><p>Görevler bu açık sayfa oturumunda tutulur.</p></main><script>const task=document.querySelector("#task"),list=document.querySelector("#list");document.querySelector("#add").onclick=()=>{const v=task.value.trim();if(!v||list.children.length>=50)return;const li=document.createElement("li"),c=document.createElement("input"),s=document.createElement("span");c.type="checkbox";s.textContent=v;c.onchange=()=>s.style.textDecoration=c.checked?"line-through":"none";li.append(c,s);list.append(li);task.value=""};</script></html>';
 return shell+'<label for="a">Birinci sayı</label><input id="a" type="number"><label for="op">İşlem</label><select id="op"><option>+</option><option>-</option><option>×</option><option>÷</option></select><label for="b">İkinci sayı</label><input id="b" type="number"><button id="go">Hesapla</button><p id="out" aria-live="polite"></p></main><script>const calc='+calculate.toString()+';document.querySelector("#go").onclick=()=>{const a=document.querySelector("#a"),b=document.querySelector("#b"),v=a.value&&b.value?calc(Number(a.value),Number(b.value),document.querySelector("#op").value):null;document.querySelector("#out").textContent=v===null?"Geçersiz işlem":String(v)};</script></html>';
}
export const capabilityText=()=>[
 'DNZ JARVIS V3 geliştirme sürümü. Yeteneğin varlığı gerçek cihaz testinin yerine geçmez.',
 'ENGINEER: 2D/3D oyun, doğrulanmış model tasarımlı hesaplama uygulamaları ve kaynak kod taslağı; izole Python kaynak ve test hattı; her tür yazılımı bağımsız geliştiremez.',
 'REPAIR: yalnız bilinen üç kaynak hatası; ayrı aday dal ve CI sorgusu.',
 'VISION: seçilen görsel veya Android onaylı tek ekran karesi yerel analiz; sürekli izleme yok.',
 'CONTROL: açıkça istenen destekli Android komutları; sınırsız dokunma yok.',
 'BROWSER: web araması, en çok üç izinli teknik belge okuma ve kaynak raporu; yapılandırılmış model ile açık istekli kod taslağı. Keyfi site açma veya bağımsız doğrulama yok.',
 'DOWNLOAD PRO: Bulutta belge indir: URL; izinli metin/JSON, en fazla 64 KB. Bulut belgesini kaydet ile SHA-256 kontrolünden sonra özel cihaz alanına kaydetme; Son dosyayı paylaş ile kullanıcı onaylı dışa aktarma. Otomatik çalıştırma yok.',
 'MODEL PRO: Bulut modelini dene; yapılandırılmış model için açık istekli canlı doğrulama, yanıt süresi ve hata kategorisi. Gerçek API bağlantısı ayrıca doğrulanmalıdır.',
 'MEMORY: şifreli yerel notlar; GitHub proje referansları ve telefonda görev kimlikleri; tüm sunucu geçmişi garanti değil.',
 'PUBLISHER: taslak, operatör ön kontrolü ve yapılandırılırsa salt okunur sürüm sorgusu; canlı Google Play yayını bağlı değil.',
 'VOICE: cihazın Türkçe sesi ve ayarlanabilir konuşma hızı, uygulama ön planda.',
 'REMOTE: mevcut yetkili PC eşleştirme altyapısı ve bağlantı kontrolü; bağlı PC olmadan işlem yok.',
 'AUTONOMY: sınırlı görev kuyruğu, kalıcı kimlikler ve tek adımda denetim/onarım; kesintisiz arka plan garantisi yok.',
 'CORE: açık komut yönlendirmesi ve seçilen model; bağımsız genel ajan değil.',
 'INTERFACE: Türkçe hızlı komutlar ve GitHub bağlantıları.'
].join('\n');
/** A direct user click can open only a GitHub artifact/run link. */
export function buildLinks(text:string):string[]{
 const matches=text.match(/https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/[0-9]+(?:\/artifacts\/[0-9]+)?/g)||[];
 return [...new Set(matches)].slice(0,3);
}
