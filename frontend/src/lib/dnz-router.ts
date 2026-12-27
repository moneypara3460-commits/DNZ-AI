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

/** Accept a complete exact project object, including common model prose/fences.
 *  Never fill missing files, repair JSON heuristically, or execute its contents. */
function parseCompleteJson(raw:string,normalize:(p:any)=>string|null):string|null{
 if(raw.length>40000)return null;
 const candidates=[raw.trim()];
 for(const m of raw.matchAll(/\x60\x60\x60(?:json)?[ \t]*\r?\n([\s\S]*?)\x60\x60\x60/gi)){
  if(candidates.length>=6)break;
  candidates.push(m[1].trim());
 }
 // Find a balanced JSON object while respecting escaped quotes and braces inside strings.
 const start=raw.indexOf('{');
 if(start>=0){
  let depth=0,inString=false,escaped=false;
  for(let i=start;i<raw.length;i++){
   const c=raw[i];
   if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')inString=false;continue;}
   if(c==='"')inString=true;
   else if(c==='{')depth++;
   else if(c==='}'&&--depth===0){candidates.push(raw.slice(start,i+1));break;}
  }
 }
 const valid=new Set<string>();
 for(const text of candidates){
  try{
   const p=JSON.parse(text);
   const normalized=normalize(p);if(normalized)valid.add(normalized);
  }catch{/* try another complete candidate */}
 }
 return valid.size===1?[...valid][0]:null;
}
export function parsePythonProject(raw:string):string|null{
 return parseCompleteJson(raw,p=>{
  if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).sort().join(',')!=='README.md,main.py,test_main.py')return null;
  if(!Object.values(p).every(v=>typeof v==='string'&&v.trim().length>0&&new TextEncoder().encode(v).length<=12000&&!v.includes('\0')))return null;
  return JSON.stringify({'main.py':p['main.py'],'test_main.py':p['test_main.py'],'README.md':p['README.md']});
 });
}
export function parseAndroidDesign(raw:string):string|null{
 return parseCompleteJson(raw,p=>{
  const keys=(x:any,w:string)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===w;
  const label=(v:unknown,n:number)=>typeof v==='string'&&v.length>=1&&v.length<=n&&/^[\p{L}\p{N} _.,:!?()%₺€$/+\-]+$/u.test(v);
  if(!keys(p,'fields,results,subtitle,theme,title')||!label(p.title,40)||!label(p.subtitle,100)||!['ocean','forest','sunset','graphite','violet'].includes(p.theme)||!Array.isArray(p.fields)||p.fields.length<1||p.fields.length>6||!Array.isArray(p.results)||p.results.length<1||p.results.length>4)return null;
  const ids=new Set<string>();
  for(const f of p.fields){if(!keys(f,'id,label')||typeof f.id!=='string'||!(/^[a-z][a-z0-9_]{0,15}$/.test(f.id))||ids.has(f.id)||f.id==='go'||/^out[0-3]$/.test(f.id)||!label(f.label,35))return null;ids.add(f.id);}
  const expr=(e:any,d=0):boolean=>{
   if(d>5)return false;
   if(keys(e,'field'))return typeof e.field==='string'&&ids.has(e.field);
   if(keys(e,'number'))return typeof e.number==='number'&&Number.isFinite(e.number)&&Math.abs(e.number)<=1e6;
   return keys(e,'left,op,right')&&['add','sub','mul','div','min','max'].includes(e.op)&&expr(e.left,d+1)&&expr(e.right,d+1);
  };
  if(!p.results.every((v:any)=>keys(v,'expr,label,unit')&&label(v.label,35)&&typeof v.unit==='string'&&(v.unit===''||label(v.unit,12))&&expr(v.expr)))return null;
  const out=JSON.stringify({title:p.title,subtitle:p.subtitle,theme:p.theme,fields:p.fields,results:p.results});
  return new TextEncoder().encode(out).length<=12000?out:null;
 });
}
type PythonDraft={source:string|null;reason:'ok'|'no_models'|'invalid_response'|'unavailable'|'aborted';attempts:number};
export async function draftPythonWithPhone(request:string,signal:AbortSignal):Promise<PythonDraft>{
 if(PRIVATE.test(request)||signal.aborted||request.length>400)return {source:null,reason:'aborted',attempts:0};
 return draftStructured(request,signal,'Return ONLY one valid JSON object with exactly three keys main.py, test_main.py, README.md, values complete text files. Example shape: {"main.py":"def add(a,b):\n    return a+b\n","test_main.py":"import unittest\nfrom main import add\nclass TestAdd(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2,3),5)\n","README.md":"# Example"}. Build the requested utility, not the example. Keep the project short. No IO/network/credentials/dynamic code/OS calls. Imports only main, unittest, math, decimal, statistics, fractions, collections, itertools, functools, re, datetime, typing, dataclasses, enum, bisect, heapq, operator, random, string, calendar, json. Never claim tests ran.',parsePythonProject);
}
export async function draftAndroidWithPhone(request:string,signal:AbortSignal):Promise<PythonDraft>{
 return draftStructured(request,signal,'Return ONLY a JSON object describing an offline numerical form Android app. No arbitrary code or network. Exact keys title (1-40 chars), subtitle (1-100), theme (ocean/forest/sunset/graphite/violet), fields (1-6 objects with id lowercase ASCII identifier 1-16, label 1-35), results (1-4 objects with label 1-35, unit 0-12, expr). Expressions are nested JSON only: {"field":"income"}, {"number":100}, or {"op":"sub","left":{"field":"income"},"right":{"field":"expense"}}. Allowed ops add/sub/mul/div/min/max, depth <=5, refer only to declared fields. Avoid HTML or quotes in labels; no go or out0-out3 ids. Design the requested calculation with meaningful fields and formulas, not executable code. If not a numerical form, do not fabricate a solution.',parseAndroidDesign);
}
async function draftStructured(request:string,signal:AbortSignal,system:string,parse:(text:string)=>string|null):Promise<PythonDraft>{
 if(PRIVATE.test(request)||signal.aborted||request.length>400)return {source:null,reason:'aborted',attempts:0};
 const state=await gemmaState(),link=loadLink();
 const messages:Msg[]=[{role:'system',content:system},{role:'user',content:request}];
 const all=routes(link,pcKeys(),messages,null,state.state==='ready',{max_tokens:3000});
 // This task can make several attempts, so exclude paid/custom routes even when selected.
 const free=all.filter(route=>!('url' in route)||(
  route.name==='NVIDIA'||route.name==='Google'||(route.name==='OpenRouter'&&typeof route.body.model==='string'&&route.body.model.endsWith(':free'))
 ));
 const selected:Route[]=[];
 // Prefer a diversity of configured providers, including the ready local model.
 const seen=new Set<string>();
 for(const route of free){if(!seen.has(route.name)){selected.push(route);seen.add(route.name);}}
 for(const route of free){if(!selected.includes(route))selected.push(route);}
 if(!selected.length)return {source:null,reason:'no_models',attempts:0};
 const budget=AbortSignal.any([signal,AbortSignal.timeout(115000)]);
 let attempts=0,invalid=false;
 for(const route of selected.slice(0,4)){
  if(budget.aborted)break;
  attempts++;
  try{
   let text='';
   const deadline=AbortSignal.any([budget,AbortSignal.timeout(28000)]);
   for await(const delta of answer(route,messages,null,deadline)){
    text+=delta;if(text.length>40000)throw Error('response too large');
   }
   if(deadline.aborted)continue;
   const source=parse(text);
   if(source&&!signal.aborted)return {source,reason:'ok',attempts};
   invalid=true;
  }catch{/* try next configured route, without exposing raw provider errors */}
 }
 return {source:null,reason:signal.aborted?'aborted':invalid?'invalid_response':'unavailable',attempts};
}
