import { expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: async (_: string, c: { text?: string }) => (c.text === 'door' ? {} : { said: 'Opening Clock.' }) }));

import { nextClock, parseCommand, runCommand, parseTaskPlan, executeTaskPlan } from './commands';

const NOW = new Date(2026, 2, 1, 15, 0); // 1 March 2026, 3 pm
const said = (s: string, linked = false) => parseCommand(s, linked, NOW);

it.each([
  ['Open WhatsApp.', { action: 'open', text: 'WhatsApp' }],
  ['hey Ultron, can you open the camera app please', { action: 'open', text: 'camera' }],
  ['open माय जियो', { action: 'open', text: 'माय जियो' }],
  ['open settings', { action: 'settings', text: 'main' }],
  ['open Wi-Fi settings', { action: 'settings', text: 'wifi' }],
  ['Set an alarm for 7:30 am', { action: 'alarm', hour: 7, minute: 30, text: '' }],
  ['set alarm at 6 p.m. called gym', { action: 'alarm', hour: 18, minute: 0, text: 'gym' }],
  ['wake me up at 7', { action: 'alarm', hour: 7, minute: 0, text: 'Wake up' }],
  ['set a timer for 10 minutes', { action: 'timer', number: 600 }],
  ['start a 2 hour timer', { action: 'timer', number: 7200 }],
  ['remind me in 20 minutes to check the oven', { action: 'remindin', number: 1200, text: 'check the oven' }],
  ['remind me to stretch in an hour', { action: 'remindin', number: 3600, text: 'stretch' }],
  ['remind me to call mom at 5 pm', { action: 'remindat', hour: 17, minute: 0, text: 'call mom' }],
  ['remind me at 9 pm to lock the door', { action: 'remindat', hour: 21, minute: 0, text: 'lock the door' }],
  ['remind me tomorrow at 9 to pay the rent', { action: 'remindat', hour: 9, minute: 0, text: 'pay the rent' }],
  ['remind me to pay the rent tomorrow at 6 pm', { action: 'toofar' }],
  ['pause the music', { action: 'pause' }],
  ['play the next song', { action: 'next' }],
  ['volume 40%', { action: 'volume', number: 40 }],
  ['turn the volume up', { action: 'louder' }],
  ['turn on the flashlight', { action: 'torch', number: 1 }],
  ['torch off', { action: 'torch', number: 0 }],
  ["what's my battery", { action: 'battery' }],
  ['call +91 98765 43210', { action: 'call', text: '+919876543210' }],
  ['play Lonely by Akon', { action: 'playthis', text: 'Lonely by Akon' }],
  ['play a song called Kesariya on YouTube', { action: 'playthis', text: 'Kesariya' }],
])('%s', (text, want) => expect(said(text)).toEqual(want));

it.each([
  'open whatsapp and message Ravi, then call him back in the evening', 'turn on the lights', 'call me boss', 'call it a day', 'call Mom', 'set an alarm', 'remind me about the meeting', 'remind me to be kind',
  'set an alarm for 25', 'what is the time', 'how does a battery work', 'play a game with me', 'play chess', 'play', 'volume 400', 'set a timer for 0 seconds', '',
])('leaves "%s" to the AI', (text) => expect(said(text)).toBeNull());

it('linked to the PC, the PC does them unless you say "on my phone"', () => {
  expect(said('open youtube', true)).toBeNull();
  expect(said('open youtube on my phone', true)).toEqual({ action: 'open', text: 'youtube' });
  expect(said('turn on the torch on my phone', true)).toEqual({ action: 'torch', number: 1 });
});

it('reads clock times as the next moment they can mean', () => {
  const at = (t: string, morning = false) => nextClock(t, NOW, morning)?.toString() ?? null;
  expect(at('7')).toBe(new Date(2026, 2, 1, 19, 0).toString());
  expect(at('7', true)).toBe(new Date(2026, 2, 2, 7, 0).toString());
  expect(at('noon')).toBe(new Date(2026, 2, 2, 12, 0).toString());
  for (const bad of ['24', '7:61', '13 pm', '0 am', 'soon']) expect(at(bad)).toBeNull();
});

it('hands back what the phone cannot do', async () => {
  expect(await runCommand({ action: 'open', text: 'clock' })).toBe('Opening Clock.');
  expect(await runCommand({ action: 'open', text: 'door' })).toBeNull();
  expect(await runCommand({ action: 'toofar' })).toMatch(/24 hours/);
});

// DNZ Turkish phone commands, including unsupported multi-step and invalid values.
it.each([
  ["YouTube'u aç", { action: 'open', text: 'YouTube' }],
  ['Galeriyi aç', { action: 'open', text: 'Galeri' }],
  ['Feneri aç', { action: 'torch', number: 1 }],
  ['Şarjım ne kadar kaldı?', { action: 'battery' }],
  ['Sesi yüzde 40 ayarla', { action: 'volume', number: 40 }],
  ['Saat 07:30 alarm kur', { action: 'alarm', hour: 7, minute: 30, text: '' }],
  ['10 dakika zamanlayıcı kur', { action: 'timer', number: 600 }],
  ["Google'da CNC freze ara", { action: 'websearch', text: 'CNC freze' }],
])('Turkish: %s', (text, want) => expect(said(text)).toEqual(want));
it.each(['sesi yüzde 400 ayarla', 'saat 25 alarm kur', 'YouTube aç ve mesaj gönder', 'kapıyı aç'])('rejects unsupported Turkish request: %s', text => expect(said(text)).toBeNull());
it('keeps Turkish local commands off on linked PC unless explicit', () => {
  expect(said('Feneri aç', true)).toBeNull();
  expect(said('Feneri aç telefonumda', true)).toEqual({ action: 'torch', number: 1 });
});


it('recognizes new Turkish search and volume wording', () => {
  expect(said('Sesi yüzde 50 yap')).toEqual({ action: 'volume', number: 50 });
  expect(said("YouTube'da müzik ara")).toEqual({ action: 'youtubesearch', text: 'müzik' });
  expect(said('Hesap makinasını aç')).toEqual({ action: 'open', text: 'Hesap Makinesi' });
});
it('plans explicit bounded tasks in the user order', () => {
  expect(parseTaskPlan("Feneri kapat, sesi yüzde 50 yap ve Instagram'ı aç")?.commands).toEqual([
    { action: 'torch', number: 0 }, { action: 'volume', number: 50 }, { action: 'open', text: 'Instagram' },
  ]);
});
it('rejects unsupported actions and early foreground handoff without executing any step', () => {
  for (const text of ['Feneri aç ve mesaj gönder', 'Instagram aç ve feneri kapat', 'Feneri aç ve sesi yüzde 400 yap']) {
    expect(parseTaskPlan(text)?.commands).toEqual([]);
    expect(parseTaskPlan(text)?.error).toBeTruthy();
  }
  expect(parseTaskPlan('Feneri aç ve feneri kapat', true)).toBeNull();
  expect(parseTaskPlan('Bana fizik ve kimya anlat')).toBeNull();
});
it('stops on native failure, preserving prior outcome and never running later commands', async () => {
  const plan = parseTaskPlan('Feneri aç, sesi yüzde 40 yap ve Chrome aç')!;
  const runner = vi.fn().mockResolvedValueOnce({ ok: true, said: 'Fener açıldı.' }).mockResolvedValueOnce({ ok: false, said: 'Ses değişmedi.' });
  const result = await executeTaskPlan(plan, new AbortController().signal, runner);
  expect(runner).toHaveBeenCalledTimes(2);
  expect(result).toContain('Kalan adımlar çalıştırılmadı');
  expect(result).toContain('Fener açıldı');
});
it('does not start another step after cancellation', async () => {
  const controller = new AbortController();
  const runner = vi.fn(async () => { controller.abort(); return { ok: true, said: 'Fener açıldı.' }; });
  await executeTaskPlan(parseTaskPlan('Feneri aç ve feneri kapat')!, controller.signal, runner);
  expect(runner).toHaveBeenCalledTimes(1);
});


it('supports explicit app handoffs without sending any message', () => {
  expect(said('Haritalarda Taksim ara')).toEqual({ action: 'mapssearch', text: 'Taksim' });
  expect(said('SMS taslağı: 05551234567 | Merhaba!')).toEqual({ action: 'smsdraft', text: '05551234567|Merhaba!' });
  expect(said('Paylaşım taslağı: Merhaba, nasılsın?')).toEqual({ action: 'sharedraft', text: 'Merhaba, nasılsın?' });
  expect(parseTaskPlan('SMS taslağı: 05551234567 | Merhaba, nasılsın')).toBeNull();
});


it('parses only explicit bounded calculator-screen sessions', () => {
  expect(said('Ekran hesabı: 12 + 34 =')).toEqual({ action: 'screenlab', text: '12+34=' });
  expect(said('Ekran kontrolü ayarları')).toEqual({ action: 'screenlabsettings' });
  expect(said('Ekran hesabı: 12345678901234567')).toBeNull();
  expect(said('Ekran hesabı: Instagram')).toBeNull();
  expect(said('Ekran hesabı: 7', true)).toBeNull();
  expect(parseTaskPlan('Feneri aç ve ekran hesabı: 7')?.error).toBeTruthy();
});


it('requires explicit guided-screen requests and never adds them to a generic multi-command plan', () => {
  expect(said('Ekran görevi: Instagram profil')).toEqual({ action: 'screenguided', text: 'Instagram profil' });
  expect(said('Ekran ai: YouTube ara | CNC')).toEqual({ action: 'screenguidedai', text: 'YouTube ara | CNC' });
  expect(said('Ekran kontrolünü durdur')).toEqual({ action: 'screenstop' });
  expect(said('Ekran görevi: LAB yaz | Merhaba', true)).toBeNull();
  expect(parseTaskPlan('Ekran görevi: LAB yaz | Merhaba ve dünya')).toBeNull();
});
