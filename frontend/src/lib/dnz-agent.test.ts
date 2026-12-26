import {expect,it,vi} from 'vitest';
vi.mock('@tauri-apps/api/core',()=>({invoke:vi.fn()}));
vi.mock('./brain',()=>({answer:vi.fn(),gemmaState:vi.fn()}));
import {stripDnz,naturalPhonePlan,artifactRequest,generateGame,gameTheme} from './dnz-agent';
it('understands foreground Turkish daily tasks',()=>{
 expect(stripDnz('Deniz, feneri aç')).toBe('feneri aç');
 expect(naturalPhonePlan('DNZ, biraz ışık lazım ve sesi yarıya indir')?.commands).toEqual([{action:'torch',number:1},{action:'volume',number:50}]);
 expect(naturalPhonePlan('Galeriyi aç')?.commands[0]).toEqual({action:'open',text:'Fotoğraflar'});
 expect(naturalPhonePlan('YouTube da Gülpembe şarkısını aç')?.commands[0]).toEqual({action:'youtubesearch',text:'Gülpembe'});
});
it('never authorizes unsafe or unsupported action sequences',()=>{
 for(const t of ['Instagram aç ve feneri aç','WhatsApp mesaj gönder','şifre yaz','APK indir','ödeme yap','feneri aç ve dosyayı sil']) expect(naturalPhonePlan(t)).toBeNull();
});
it('creates a deterministic offline game prototype, not arbitrary executable model text',()=>{
 expect(artifactRequest('Deniz bugün bana bir korku oyun yap ve Google Play Console a yükle')?.kind).toBe('game');
 expect(artifactRequest('son projeyi paylaş')?.kind).toBe('export');
 expect(gameTheme('korku oyun')).toEqual({title:'Karanlık Koridor',palette:'#fb7185',speed:3.8});
 const html=generateGame('uzay <script>evil()</script>');
 expect(html).toContain('Galaksi Kaçışı');expect(html).toContain('requestAnimationFrame');expect(html).not.toContain('evil()');expect(html).not.toMatch(/https?:\/\//);
});

it('accepts natural inflections and refuses unrecognized downloads',()=>{expect(artifactRequest('bana bir korku oyunu yap')?.kind).toBe('game');expect(artifactRequest('son dosyayı dışa aktar')?.kind).toBe('export');expect(naturalPhonePlan('bir dosya indir')).toBeNull();});

