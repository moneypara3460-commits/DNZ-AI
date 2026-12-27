import {expect,it,vi} from 'vitest';
vi.mock('./brain',()=>({answer:vi.fn(),gemmaState:vi.fn(),routes:vi.fn(),pcKeys:vi.fn()}));
vi.mock('./phone',()=>({loadLink:vi.fn()}));
vi.mock('./task-planner',()=>({proposeLocalPlan:vi.fn()}));
import {groundedCandidates,groundedPlan,planMatches,requestedProvider,parsePythonProject,draftPythonWithPhone,parseAndroidDesign} from './dnz-router';
it('grounds routine natural requests without inventing actions',async()=>{
 const s=new AbortController().signal;
 expect(await groundedPlan('Telefonun fenerini yak ve ses seviyesini yüzde 35 ayarla',s)).toEqual({commands:[{action:'torch',number:1},{action:'volume',number:35}]});
 expect(await groundedPlan('pil seviyesini söyle',s)).toEqual({commands:[{action:'battery'}]});
 expect(groundedCandidates('feneri yak ve mesaj gönder')).toBeNull();
 expect(groundedCandidates('feneri yakma')).toBeNull();
 expect(groundedCandidates('feneri yak?')).toBeNull();
 expect(groundedCandidates('mesela feneri yak')).toBeNull();
 expect(planMatches({commands:[{action:'torch',number:0}]},[[{action:'torch',number:1}]])).toBe(false);
});
it('recognizes explicit model requests but excludes private inputs',()=>{
 expect(requestedProvider("ChatGPT'ye sor: Godot nedir?")).toEqual({provider:'OpenAI',question:'Godot nedir?'});
 expect(requestedProvider("Claude'a sor: kodu nasıl geliştiririm?")).toEqual({provider:'Claude',question:'kodu nasıl geliştiririm?'});
 expect(requestedProvider("ChatGPT'ye sor: şifre nedir?")).toBeNull();
});

import {answer,gemmaState,routes} from './brain';
import {loadLink} from './phone';
const files={'main.py':'def total(a,b):\n    return a+b\n','test_main.py':'import unittest\nfrom main import total\nclass T(unittest.TestCase):\n    def test_total(self):\n        self.assertEqual(total(2,3),5)\n','README.md':'# Budget'};
it('accepts full structured output with a prose or markdown wrapper, not missing files',()=>{
 const json=JSON.stringify(files);
 expect(JSON.parse(parsePythonProject('Here is the project:\n'+json+'\nDone.')!)).toEqual(files);
 expect(JSON.parse(parsePythonProject('\x60\x60\x60json\n'+json+'\n\x60\x60\x60')!)).toEqual(files);
 expect(parsePythonProject(JSON.stringify({'main.py':'x'}))).toBeNull();
 expect(parsePythonProject(json.slice(0,-3))).toBeNull();
 expect(parsePythonProject('\x60\x60\x60json\n'+json+'\n\x60\x60\x60\n\x60\x60\x60json\n'+JSON.stringify({...files,'README.md':'different'})+'\n\x60\x60\x60')).toBeNull();
});
it('tries another model when first returns invalid source, excluding paid and custom routes',async()=>{
 vi.mocked(gemmaState).mockResolvedValue({state:'ready',done:1,lowMemory:false});
 vi.mocked(loadLink).mockReturnValue({paid:'openai'} as ReturnType<typeof loadLink>);
 vi.mocked(routes).mockReturnValue([
  {name:'OpenAI',url:'https://api.openai.com',key:'fake',body:{model:'paid'}},
  {name:'NVIDIA',url:'https://integrate.api.nvidia.com',key:'fake',body:{}},
  {name:'OpenRouter',url:'https://openrouter.ai',key:'fake',body:{model:'paid'}},
  {name:'Gemma'},
 ]);
 vi.mocked(answer).mockImplementation(async function*(route){yield route.name==='NVIDIA'?'Cannot generate JSON':JSON.stringify(files);});
 const result=await draftPythonWithPhone('budget program',new AbortController().signal);
 expect(result.reason).toBe('ok');
 expect(result.attempts).toBe(2);
 expect(JSON.parse(result.source!)).toEqual(files);
 expect(vi.mocked(answer).mock.calls.map(c=>c[0].name)).toEqual(['NVIDIA','Gemma']);
});

it('accepts only bounded app layouts and arithmetic',()=>{
 const spec={title:'Bütçe',subtitle:'Kalan tutar',theme:'ocean',fields:[{id:'income',label:'Gelir'}],results:[{label:'Toplam',unit:'₺',expr:{field:'income'}}]};
 expect(JSON.parse(parseAndroidDesign(JSON.stringify(spec))!)).toEqual(spec);
 expect(parseAndroidDesign(JSON.stringify({...spec,title:'<script>'}))).toBeNull();
 expect(parseAndroidDesign(JSON.stringify({...spec,fields:[{id:'go',label:'Gelir'}]}))).toBeNull();
 expect(parseAndroidDesign(JSON.stringify({...spec,results:[{label:'x',unit:'',expr:{field:'unknown'}}]}))).toBeNull();
});
