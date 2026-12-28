import {expect,it,vi} from 'vitest';
vi.mock('@tauri-apps/api/core',()=>({invoke:vi.fn()}));
import {cloudOrigin,cloudRequest,connectCloud,disconnectCloud,runCloud,report,verifyDownloadArtifact,verifyGameArtifact} from './dnz-cloud';
it('allows HTTPS origin only and bounded explicit tasks',()=>{
 expect(cloudOrigin('https://agent.example.com')).toBe('https://agent.example.com');
 for(const s of ['http://agent.example.com','https://user@agent.example.com','https://agent.example.com/other','https://127.0.0.1','https://agent.example.com?x=1'])expect(cloudOrigin(s)).toBeNull();
 expect(cloudRequest('Bulutta araştır: Godot')).toEqual({kind:'research',prompt:'Godot'});
 expect(cloudRequest('Bulutta kod yaz: şifre')).toBeNull();
});
it('does not claim success when connection or job fails',async()=>{
 disconnectCloud();
 expect(await runCloud('Bulutta araştır: Godot',new AbortController().signal)).toContain('bağlı değil');
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({service:'dnz-agent-v3'})}));
 expect(await connectCloud('https://agent.example.com','x'.repeat(32),new AbortController().signal)).toBe(true);
 vi.stubGlobal('fetch',vi.fn().mockRejectedValue(Error('network')));
 expect(await runCloud('Bulutta araştır: Godot',new AbortController().signal)).toContain('doğrulanamadı');
 disconnectCloud();vi.unstubAllGlobals();
});

it('routes browser and game requests explicitly and verifies game digest',async()=>{
 expect(cloudRequest('bulutta belge oku: https://docs.python.org/3/library/json.html')?.kind).toBe('browser');
 expect(cloudRequest('bulutta oyun yap: uzay')?.kind).toBe('game');
 const content="<!doctype html><meta content=\"connect-src 'none'\">";
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content))),b=>b.toString(16).padStart(2,'0')).join('');
 const a={format:'dnz-game-v1',name:'dnz-game.html',content,title:'Game',sha256};
 expect(await verifyGameArtifact(JSON.stringify(a))).toEqual({content,title:'Game'});
 expect(await verifyGameArtifact(JSON.stringify({...a,content:content+'changed'}))).toBeNull();
});

it('accepts only scoped build lookup',()=>{
 expect(cloudRequest('GitHub derleme durumu: dnz/generated-0123456789abcdef')).toEqual({kind:'github_build',prompt:'dnz/generated-0123456789abcdef'});
 expect(cloudRequest('GitHub derleme durumu: main')).toBeNull();
});
it('restores job history without persisting credentials',async()=>{
 const signal=new AbortController().signal;
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({service:'dnz-agent-v3'})}));
 expect(await connectCloud('https://agent.example.com','x'.repeat(32),signal)).toBe(true);
 const id='a'.repeat(32);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({jobs:[{id,kind:'godot',status:'completed'}]})}));
 expect(await runCloud('Bulut görev geçmişi',signal)).toContain(id);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({id,kind:'godot',status:'completed',result:'{}'})}));
 expect(await runCloud('Bulut görevini aç: '+id,signal)).not.toContain('uyuşmadı');
 disconnectCloud();vi.unstubAllGlobals();
});

it('routes only explicitly scoped repair commands',()=>{
 expect(cloudRequest('GitHub hatayı düzelt: dnz/generated-0123456789abcdef')).toEqual({kind:'github_repair',prompt:'dnz/generated-0123456789abcdef'});
 expect(cloudRequest('GitHub hatayı düzelt: main')).toBeNull();
});

it('routes proof lookup to the original scoped branch only',()=>{
 expect(cloudRequest('GitHub onarım sonucu: dnz/generated-0123456789abcdef')).toEqual({kind:'github_repair_status',prompt:'dnz/generated-0123456789abcdef'});
 expect(cloudRequest('GitHub onarım sonucu: main')).toBeNull();
});

it('routes bounded new operations, never arbitrary shell',()=>{
 expect(cloudRequest('Bulutta uygulama yap: bütçe hesaplayıcı')?.kind).toBe('app');
 expect(cloudRequest('İnternette araştır: Godot')?.kind).toBe('web_search');
 expect(cloudRequest('Play Console bağlantı durumu')?.kind).toBe('play_status');
 expect(cloudRequest('GitHub projeyi denetle: main')).toBeNull();
 expect(cloudRequest('GitHub projeyi denetle: dnz/generated-0123456789abcdef')?.kind).toBe('github_inspect');
});

it('routes scoped Python projects and status lookups',()=>{
 expect(cloudRequest("GitHub'da Python projesi oluştur: hesaplama")?.kind).toBe('python_project');
 expect(cloudRequest("GitHub Python test durumu: dnz/python-0123456789abcdef")?.kind).toBe('python_status');
 expect(cloudRequest("GitHub Python test durumu: main")).toBeNull();
});

it('routes explicit Python repair and proof commands',()=>{
 expect(cloudRequest('GitHub Python projesini onar: dnz/python-0123456789abcdef')?.kind).toBe('python_repair');
 expect(cloudRequest('GitHub Python onarım sonucu: dnz/python-0123456789abcdef')?.kind).toBe('python_repair_status');
 expect(cloudRequest('GitHub Python projesini onar: main')).toBeNull();
});

it('routes exact Android build lookups only',()=>{
 expect(cloudRequest('GitHub Android derleme durumu: dnz/app-0123456789abcdef')?.kind).toBe('android_status');
 expect(cloudRequest('GitHub Android derleme durumu: main')).toBeNull();
});

it('routes explicit bounded research and research-based drafts',()=>{
 expect(cloudRequest('Ayrıntılı araştır: Python JSON')).toEqual({kind:'research_pro',prompt:'Python JSON'});
 expect(cloudRequest('Araştırarak kod taslağı hazırla: Godot kamera')).toEqual({kind:'research_code',prompt:'Godot kamera'});
 expect(cloudRequest('Ayrıntılı araştır: şifre')).toBeNull();
 expect(cloudRequest('Ayrıntılı araştır: '+'x'.repeat(221))).toBeNull();
});

it('routes explicit download and rejects altered document bytes',async()=>{
 const url='https://docs.python.org/3/library/json.html';
 expect(cloudRequest('Bulutta belge indir: '+url)).toEqual({kind:'download_pro',prompt:url});
 expect(cloudRequest('Bulutta belge indir: http://example.com/a')).toBeNull();
 const content='technical text';
 const bytes=new TextEncoder().encode(content);
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const a={format:'dnz-download-v1',name:'document.txt',mime:'text/plain',size:bytes.length,content_base64:btoa(content),sha256,executed:false};
 expect(await verifyDownloadArtifact(JSON.stringify(a))).toBe(content);
 expect(await verifyDownloadArtifact(JSON.stringify({...a,content_base64:btoa('altered  text')}))).toBeNull();
 expect(await verifyDownloadArtifact(JSON.stringify({...a,name:'test.apk'}))).toBeNull();
 expect(await verifyDownloadArtifact(JSON.stringify({...a,executed:true}))).toBeNull();
});

it('reports model diagnostics without claiming failed verification succeeded',()=>{
 const job={id:'a'.repeat(32),kind:'model_probe',status:'completed'};
 expect(report({...job,result:JSON.stringify({live_test:true,provider:'openai',model:'test',elapsed_ms:123})})).toContain('123 ms');
 expect(report({...job,result:JSON.stringify({live_test:false,status:'rate_or_quota_limit',elapsed_ms:50})})).toContain('kota');
 expect(report({...job,result:JSON.stringify({live_test:false,status:'authentication'})})).toContain('kimlik doğrulaması');
 expect(report({...job,result:JSON.stringify({live_test:false,status:'not_configured'})})).toContain('ayarları eksik');
});

it('keeps explicit research ahead of automatic game routing and rejects old servers',async()=>{
 const signal=new AbortController().signal;
 const id='b'.repeat(32);
 const fetchMock=vi.fn().mockResolvedValue({ok:true,json:async()=>({service:'dnz-agent-v3',features:[]})});
 vi.stubGlobal('fetch',fetchMock);
 try{
  expect(await connectCloud('https://agent.example.com','x'.repeat(32),signal)).toBe(true);
  expect(await runCloud('Araştırarak kod taslağı hazırla: oyun yap',signal,true)).toContain('Sunucu bu V3 özelliğini desteklemiyor');
  expect(fetchMock.mock.calls.every(c=>String(c[0]).endsWith('/health'))).toBe(true);
  fetchMock.mockImplementation(async(url,options)=>({ok:true,json:async()=>String(url).endsWith('/health')?{features:['research_code']}:{id,kind:'research_code',status:'queued'}}));
  expect(await runCloud('Araştırarak kod taslağı hazırla: oyun yap',signal,true)).toContain('sırada');
  const body=JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length-1][1].body);
  expect(body.kind).toBe('research_code');
 }finally{disconnectCloud();vi.unstubAllGlobals();}
});
