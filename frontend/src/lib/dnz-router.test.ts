import {expect,it,vi} from 'vitest';
vi.mock('./brain',()=>({answer:vi.fn(),gemmaState:vi.fn(),routes:vi.fn(),pcKeys:vi.fn()}));
vi.mock('./phone',()=>({loadLink:vi.fn()}));
vi.mock('./task-planner',()=>({proposeLocalPlan:vi.fn()}));
import {groundedCandidates,groundedPlan,planMatches,requestedProvider} from './dnz-router';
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
