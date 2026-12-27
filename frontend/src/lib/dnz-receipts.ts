/** Local receipt metadata only. No prompt, output, auth token, or API keys. */
export type Receipt={id:string;kind:string;status:string};
const KEY='dnz.job.receipts.v1';
const ID=/^[a-f0-9]{32}$/;
const KIND=/^[a-z_]{2,40}$/;
const STATUS=new Set(['queued','running','completed','failed','cancelled']);
function clean(x:unknown):Receipt|null{
 if(!x||typeof x!=='object')return null;
 const r=x as Receipt;
 return typeof r.id==='string'&&ID.test(r.id)&&typeof r.kind==='string'&&KIND.test(r.kind)&&STATUS.has(r.status)?{id:r.id,kind:r.kind,status:r.status}:null;
}
export function readReceipts(origin:string,store?:Pick<Storage,'getItem'>):Receipt[]{
 try{const data=JSON.parse((store??localStorage).getItem(KEY+':'+origin)||'[]');return Array.isArray(data)?data.map(clean).filter((x):x is Receipt=>!!x).slice(0,20):[];}catch{return [];}
}
export function rememberReceipt(origin:string,value:unknown,store?:Pick<Storage,'getItem'|'setItem'>):void{
 const row=clean(value);if(!row)return;
 try{const s=store??localStorage;s.setItem(KEY+':'+origin,JSON.stringify([row,...readReceipts(origin,s).filter(x=>x.id!==row.id)].slice(0,20)));}catch{/* optional metadata; never block a real job */}
}
