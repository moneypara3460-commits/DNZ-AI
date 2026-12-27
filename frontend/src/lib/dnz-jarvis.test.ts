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
