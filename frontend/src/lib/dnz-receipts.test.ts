import {expect,it} from 'vitest';
import {readReceipts,rememberReceipt} from './dnz-receipts';
it('persists only receipt metadata, scoped by authenticated origin',()=>{
 const data=new Map<string,string>();
 const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 const id='a'.repeat(32),origin='https://worker.example.com';
 rememberReceipt(origin,{id,kind:'game',status:'queued',token:'secret',prompt:'private'},store);
 rememberReceipt(origin,{id,kind:'game',status:'completed'},store);
 expect(readReceipts(origin,store)).toEqual([{id,kind:'game',status:'completed'}]);
 expect(readReceipts('https://other.example.com',store)).toEqual([]);
 expect([...data.values()].join('')).not.toContain('secret');
 expect([...data.values()].join('')).not.toContain('private');
});
