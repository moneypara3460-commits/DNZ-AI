import {expect,it} from 'vitest';
import {utilityRequest,utilityHtml,calculate,buildLinks,capabilityText} from './dnz-jarvis';
it('generates only explicit offline utility types',()=>{
 expect(utilityRequest('uygulama yap: görev listesi')).toBe('checklist');
 expect(utilityRequest('uygulama yap: hesap makinesi')).toBe('calculator');
 expect(utilityRequest('uygulama yap: hesap makinesi ve yükle')).toBeNull();
 expect(utilityHtml('checklist')).toContain('textContent=v');
 expect(utilityHtml('calculator')).toContain('connect-src');
 expect(calculate(8,2,'÷')).toBe(4);
 expect(calculate(8,0,'÷')).toBeNull();
 expect(calculate(4,3,'×')).toBe(12);
});
it('limits links and reports incomplete capabilities',()=>{
 expect(buildLinks('https://evil.test/a https://github.com/a/b/actions/runs/123/artifacts/456')).toEqual(['https://github.com/a/b/actions/runs/123/artifacts/456']);
 expect(capabilityText()).toContain('canlı Google Play yayını bağlı değil');
});

it('executes the actual generated calculator click handler',()=>{
 const a={value:'8'}, b={value:'2'}, op={value:'÷'}, go={onclick:()=>{}}, out={textContent:''};
 const nodes:Record<string,unknown>={'#a':a,'#b':b,'#op':op,'#go':go,'#out':out};
 const script=utilityHtml('calculator').match(/<script>([\s\S]*?)<\/script>/)?.[1];
 expect(script).toBeTruthy();
 // Only the fixed local template is executed in this isolated test with a fake DOM.
 new Function('document',script!)({querySelector:(key:string)=>nodes[key]});
 go.onclick();expect(out.textContent).toBe('4');
 b.value='0';go.onclick();expect(out.textContent).toBe('Geçersiz işlem');
});
it('executes the fixed checklist handler without HTML injection',()=>{
 const task={value:'<img src=x onerror=alert(1)>'},add={onclick:()=>{}};
 type Item={type?:string;textContent?:string;checked?:boolean;onchange?:()=>void;style:Record<string,string>;children:Item[];append:(...items:Item[])=>void};
 const make=():Item=>({style:{},children:[],append(...items){this.children.push(...items)}});
 const list=make();
 const nodes:Record<string,unknown>={'#task':task,'#add':add,'#list':list};
 const script=utilityHtml('checklist').match(/<script>([\s\S]*?)<\/script>/)?.[1];
 expect(script).toBeTruthy();
 new Function('document',script!)({querySelector:(key:string)=>nodes[key],createElement:make});
 add.onclick();expect(list.children.length).toBe(1);
 const [checkbox,label]=list.children[0].children;
 expect(label.textContent).toBe('<img src=x onerror=alert(1)>');
 checkbox.checked=true;checkbox.onchange?.();expect(label.style.textDecoration).toBe('line-through');
});
