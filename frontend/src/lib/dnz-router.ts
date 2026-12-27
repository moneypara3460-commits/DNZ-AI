import {answer,gemmaState,routes,pcKeys,type Route} from './brain';
import {loadLink} from './phone';
import {proposeLocalPlan} from './task-planner';
import type {Command,TaskPlan} from './commands';

const PRIVATE=/şifre|parola|password|otp|cvv|iban|kredi kartı|api anahtarı|(?:\d[ -]?){9,}/iu;
const UNSAFE=/\?|["“”]|(?:yapma|açma|kapatma|etme|söndürme|çalıştırma|istemiyorum|olmasın|olmasa|mesela|örneğin|diyelim|nasıl|neden|acaba|mi|mı|mu|mü|gönder|sil|ödeme|satın|yükle|hesap|izin|şifre|ekran kontrolü)(?:\s|$)/iu;
/** No arbitrary model-originated actions: the utterance must independently ground each step. */
export function groundedCandidates(input:string):Command[][]|null{
 const t=input.trim().toLocaleLowerCase('tr-TR').replace(/[.!]+$/,'');
 if(t.length>250||PRIVATE.test(t)||UNSAFE.test(t))return null;
 const parts=t.split(/\s+(?:ve sonra|ve ardından|sonra|ardından|ve)\s+/u);
 if(parts.length>4)return null;
 const result:Command[][]=[];
 for(let part of parts){
  part=part.replace(/^(?:önce|lütfen)\s+/u,'').trim();
  if(/^(?:(?:telefonun )?fenerini|feneri|ışığı|el fenerini) (?:yak|aç|çalıştır|aktif et)(?: lütfen)?$/u.test(part))result.push([{action:'torch',number:1}]);
  else if(/^(?:(?:telefonun )?fenerini|feneri|ışığı|el fenerini) (?:söndür|kapat|devre dışı bırak)(?: lütfen)?$/u.test(part))result.push([{action:'torch',number:0}]);
  else if(/^(?:pil|batarya|şarj) (?:seviyesini|durumunu|yüzdesini) (?:söyle|öğren|bildir|göster)(?: lütfen)?$/u.test(part))result.push([{action:'battery'}]);
  else if(/^(?:medya )?sesini? (?:biraz |bir tık )?(?:artır|yükselt|aç)(?: lütfen)?$/u.test(part))result.push([{action:'louder'}]);
  else if(/^(?:medya )?sesini? (?:biraz |bir tık )?(?:azalt|kıs|düşür)(?: lütfen)?$/u.test(part))result.push([{action:'quieter'}]);
  else if(/^(?:çalmakta olan )?(?:müziği|şarkıyı) (?:duraklat|durdur)(?: lütfen)?$/u.test(part))result.push([{action:'pause'}]);
  else if(/^(?:müziği|şarkıyı) (?:devam ettir|oynat)(?: lütfen)?$/u.test(part))result.push([{action:'play'}]);
  else if(/^(?:bir )?sonraki (?:şarkıya|parçaya) geç(?: lütfen)?$/u.test(part))result.push([{action:'next'}]);
  else if(/^(?:bir )?önceki (?:şarkıya|parçaya) geç(?: lütfen)?$/u.test(part))result.push([{action:'previous'}]);
  else {
   const m=part.match(/^(?:medya )?(?:sesi|ses seviyesini|telefonun sesini) (?:yüzde )?(\d{1,3})(?:'e|'a|’e|’a)? (?:getir|ayarla|yap|çıkar|indir)(?: lütfen)?$/u);
   if(!m||Number(m[1])>100)return null;
   result.push([{action:'volume',number:Number(m[1])}]);
  }
 }
 return result.length?result:null;
}
export function planMatches(plan:TaskPlan|null,candidates:Command[][]):boolean{
 if(!plan||plan.error||plan.commands.length!==candidates.length)return false;
 return plan.commands.every((c,i)=>candidates[i].some(a=>a.action===c.action&&a.number===c.number&&a.text===c.text&&a.hour===c.hour&&a.minute===c.minute));
}
export async function groundedPlan(input:string,signal:AbortSignal):Promise<TaskPlan|null>{
 const candidates=groundedCandidates(input);
 if(!candidates||signal.aborted)return null;
 // All supported candidates have explicit parameters. Avoid slow inference unless a
 // future grammar genuinely offers alternatives, and never trust ungrounded model output.
 if(candidates.every(c=>c.length===1))return {commands:candidates.map(c=>c[0])};
 const proposed=await proposeLocalPlan(input,signal).catch(()=>null);
 return !signal.aborted&&planMatches(proposed,candidates)?proposed:null;
}
export function requestedProvider(text:string):{provider:'OpenAI'|'Claude';question:string}|null{
 const m=text.trim().match(/^(chat\s*gpt(?:'ye|’ye|ye)?|openai(?:'a|’a|a)?|claude(?:'a|’a|a)?)\s+(?:şunu\s+)?(?:sor|yaz)\s*:\s*(.{2,450})$/iu);
 if(!m||PRIVATE.test(m[2]))return null;
 return {provider:/^claude/iu.test(m[1])?'Claude':'OpenAI',question:m[2].trim()};
}
type Msg={role:string;content:string};
export async function draftWithConfiguredBrains(request:string,signal:AbortSignal):Promise<{text:string;source:string}|null>{
 if(PRIVATE.test(request)||signal.aborted||request.length>500)return null;
 const state=await gemmaState();
 const messages:Msg[]=[{role:'system',content:'Türkçe cevap ver. Kullanıcının istediği yazılım için kaynak kod taslağı, çalıştırma yönergeleri ve test önerileri üret. Kod çalıştırmadığını, test etmediğini ve yayımlamadığını açıkça belirt. Gizli bilgi isteme.'},{role:'user',content:request}];
 const selected=routes(loadLink(),pcKeys(),messages,null,state.state==='ready',{max_tokens:1800});
 return collect(selected,messages,signal,24000);
}
export async function askConfiguredProvider(provider:'OpenAI'|'Claude',question:string,signal:AbortSignal):Promise<string|null>{
 if(PRIVATE.test(question)||signal.aborted)return null;
 const link=loadLink();
 // Paid model must already be explicitly selected in the app. Never switch on billing automatically.
 if(link.paid!==(provider==='OpenAI'?'openai':'claude'))return null;
 const messages:Msg[]=[{role:'system',content:'Türkçe cevap ver. Bu yalnızca sohbet isteği; araç çalıştırma veya işlem yaptığını iddia etme.'},{role:'user',content:question}];
 const selected=routes(link,pcKeys(),messages,null,false,{max_tokens:1500}).filter(r=>r.name===provider);
 const result=await collect(selected,messages,signal,9000);
 return result?.text??null;
}
async function collect(selected:Route[],messages:Msg[],signal:AbortSignal,max:number):Promise<{text:string;source:string}|null>{
 const budget=AbortSignal.any([signal,AbortSignal.timeout(120000)]);
 for(const route of selected.slice(0,5)){
  if(budget.aborted)return null;
  let text='';
  try{
   for await(const delta of answer(route,messages,null,budget)){
    text+=delta;if(text.length>max)throw Error('response too large');
   }
   if(!budget.aborted&&text.trim())return {text,source:route.name};
  }catch{if(budget.aborted)return null;}
 }
 return null;
}

export async function draftPythonWithPhone(request:string,signal:AbortSignal):Promise<string|null>{
 if(PRIVATE.test(request)||signal.aborted||request.length>400)return null;
 const state=await gemmaState();
 const messages:Msg[]=[{role:'system',content:'Return ONLY a JSON object with exactly three keys main.py, test_main.py, README.md, values complete text files. Create a small offline pure Python utility and substantive unittest, no IO/network/credentials/dynamic code/OS calls. Imports only main, unittest, math, decimal, statistics, fractions, collections, itertools, functools, re, datetime, typing, dataclasses, enum, bisect, heapq, operator, random, string, calendar, json. No introspection or dunder attributes. Never claim tests ran.'},{role:'user',content:request}];
 const result=await collect(routes(loadLink(),pcKeys(),messages,null,state.state==='ready',{max_tokens:2500}),messages,signal,36000);
 if(!result)return null;
 try{const parsed=JSON.parse(result.text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
 if(!parsed||Object.keys(parsed).sort().join(',')!=='README.md,main.py,test_main.py'||!Object.values(parsed).every(v=>typeof v==='string'&&v.length>0&&new TextEncoder().encode(v).length<=12000))return null;
 return JSON.stringify(parsed);
 }catch{return null;}
}
