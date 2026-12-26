/**
 * Instant phone commands, understood here without an AI: they work at once, offline and with no key.
 * Each pattern must cover the whole sentence; anything longer goes to the AI or to Pilot.
 * Adapted from Vikas Kashyap's Ultron phone app (mobile/src/phone/commands.ts). CommandPlugin.kt does them.
 */
import { invoke } from '@tauri-apps/api/core';

export type Command = { action: string; text?: string; number?: number; hour?: number; minute?: number };

/** "7", "7:30 am", "19:05", "noon": the next time the clock shows that. */
export function nextClock(text: string, now: Date, morning = false): Date | null {
  const t = text.trim().toLowerCase().replace(/\./g, '').replace(/\s*o'?clock/, '');
  let h: number, mi = 0, half = '';
  if (t === 'noon' || t === 'midnight') h = t === 'noon' ? 12 : 0;
  else {
    const m = t.match(/^(\d{1,2})(?:[: ](\d{2}))?\s*(am|pm)?$/);
    if (!m) return null;
    h = Number(m[1]);
    mi = Number(m[2] ?? 0);
    half = m[3] ?? '';
    if (h > 23 || mi > 59 || (half && (h < 1 || h > 12))) return null;
    if (half) h = (h % 12) + (half === 'pm' ? 12 : 0);
  }
  const at = new Date(now);
  at.setHours(h, mi, 0, 0);
  // A bare "7" may mean the evening, whichever comes first; "wake me at 7" never does.
  const vague = !half && h >= 1 && h <= 12 && t !== 'noon' && !morning;
  while (at <= now) at.setTime(at.getTime() + (vague ? 12 : 24) * 3600_000);
  return at;
}

const UNIT: Record<string, number> = { s: 1, m: 60, h: 3600 };
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
const SPAN = String.raw`(\d{1,4}|an?|one|two|three|five|ten|fifteen|twenty|thirty)\s*-?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)`;
const seconds = (n: string, unit: string) => (WORDS[n.toLowerCase()] ?? Number(n)) * UNIT[unit[0].toLowerCase()];
const CLOCK = String.raw`([\d:. ]+(?:[ap]\.?m\.?)?|noon|midnight)`;
const NAME = String.raw`([\p{L}\p{M}\p{N} .'&+-]{1,40}?)(?: app)?`;
const PIECE = String.raw`(?:(?:the|this|my) )?(?:song|track|music|video|playback|audio)`;

const alarm = (at: Date | null, text = ''): Command | null =>
  at && { action: 'alarm', hour: at.getHours(), minute: at.getMinutes(), text: text.trim() };
// A reminder is an alarm or timer with your words on it: the clock app rings on time, also after a restart.
// ponytail: so it reaches 24 hours ahead; later days need the calendar.
const DAY = 24 * 3600_000;
const remindIn = (what: string, s: number): Command => (s >= 1 && s * 1000 <= DAY ? { action: 'remindin', number: s, text: what.trim() } : { action: 'toofar' });
function remindAt(what: string, clock: string, tomorrow: boolean, now: Date): Command | null {
  // "tomorrow at 9" is its morning; read it from midnight.
  const from = tomorrow ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, -1) : now;
  const at = nextClock(clock, from, tomorrow);
  if (!at) return null;
  return at.getTime() - now.getTime() > DAY ? { action: 'toofar' } : { action: 'remindat', hour: at.getHours(), minute: at.getMinutes(), text: what.trim() };
}
const torch = (how: string): Command => ({ action: 'torch', number: /on|enable/i.test(how) ? 1 : 0 });
const LIGHT = String.raw`(?:the |my )?(?:flash ?light|torch(?: ?light)?)`;

/** Android settings pages, by what people call them. CommandPlugin.kt has the same names. */
const PAGES: Record<string, string> = {
  '': 'main', phone: 'main', wifi: 'wifi', 'wi-fi': 'wifi', bluetooth: 'bluetooth', display: 'display', screen: 'display', sound: 'sound',
  volume: 'sound', battery: 'battery', storage: 'storage', apps: 'apps', app: 'apps', location: 'location', notification: 'notifications', notifications: 'notifications',
};

type Rule = [string, (m: RegExpMatchArray, now: Date) => Command | null];
const RULES: Rule[] = [
  [`(?:pause|stop|halt)(?: playing)? ${PIECE}|pause|stop playing`, () => ({ action: 'pause' })],
  [`(?:resume|continue|unpause)(?: playing)? ${PIECE}|play (?:some |the |my )?music`, () => ({ action: 'play' })],
  ['(?:(?:play|skip to|go to) )?(?:the )?next (?:song|track|video)|skip (?:this |the )?(?:song|track|video)', () => ({ action: 'next' })],
  ['(?:(?:play|go (?:back )?to) )?(?:the )?(?:previous|last) (?:song|track|video)', () => ({ action: 'previous' })],
  ['(?:turn )?(?:the )?volume (up|down)|turn (up|down) (?:the )?volume|(?:make it |play it )?(louder|quieter)', (m) => ({ action: /up|louder/i.test(m[1] ?? m[2] ?? m[3]) ? 'louder' : 'quieter' })],
  ['(?:set (?:the |my )?|turn (?:the |my )?)?volume (?:to |at )?(\\d{1,3})\\s*(?:%|percent)?', (m) => (Number(m[1]) <= 100 ? { action: 'volume', number: Number(m[1]) } : null)],
  ['mute(?: (?:the )?(?:sound|volume|music|phone))?', () => ({ action: 'volume', number: 0 })],
  [`(?:turn|switch) (on|off) ${LIGHT}|(enable|disable) ${LIGHT}|(?:turn |switch )?${LIGHT} (on|off)`, (m) => torch(m[1] ?? m[2] ?? m[3])],
  [`(?:set|create|make) (?:an |my )?alarm (?:for |at )?${CLOCK}(?: (?:called|named|for|to) (.{1,60}))?`, (m, now) => alarm(nextClock(m[1], now), m[2])],
  [`wake me(?: up)? at ${CLOCK}`, (m, now) => alarm(nextClock(m[1], now, true), 'Wake up')],
  [
    `(?:(?:set|start) (?:a |an )?)?(?:timer (?:for |of )?${SPAN}|${SPAN} timer)`,
    (m) => {
      const s = seconds(m[1] ?? m[3], m[2] ?? m[4]);
      return s >= 1 && s <= 86400 ? { action: 'timer', number: s } : null;
    },
  ],
  [`remind me (?:in|after) ${SPAN} (?:to|about|that) (.{2,100})`, (m) => remindIn(m[3], seconds(m[1], m[2]))],
  [`remind me (?:to|about|that) (.{2,100}?) (?:in|after) ${SPAN}`, (m) => remindIn(m[1], seconds(m[2], m[3]))],
  [`remind me (tomorrow )?at ${CLOCK}( tomorrow)? (?:to|about|that) (.{2,100})`, (m, now) => remindAt(m[4], m[2], !!(m[1] || m[3]), now)],
  [`remind me (tomorrow )?(?:to|about|that) (.{2,100}?)( tomorrow)? at ${CLOCK}( tomorrow)?`, (m, now) => remindAt(m[2], m[4], !!(m[1] || m[3] || m[5]), now)],
  ["what(?:'?s| is) (?:my |the )?battery(?: level| status| percentage)?|how much battery (?:do i have|is left)(?: left)?|(?:my )?battery (?:level|status|percentage)", () => ({ action: 'battery' })],
  ['(?:open|show|go to) (?:the |my )?(?:([\\p{L}-]+) )?settings', (m) => {
    const page = PAGES[(m[1] ?? '').toLowerCase()];
    return page ? { action: 'settings', text: page } : null;
  }],
  // A number only: names need the contacts permission, which comes later.
  ['(?:call|dial|phone) (\\+?[\\d ()-]{3,20})', (m) => ({ action: 'call', text: m[1].replace(/[^\d+]/g, '') })],
  ['play (?!(?:me |a |an |the |some |any |my )*(?:games?|quiz|chess|cards|trivia|music|songs?|videos?|something|anything|along|with|it|that|this|them|one|store)$)(?!.*\\b(?:game|quiz|chess|with me|and then)\\b)(.{2,80})', (m) => {
    const what = m[1].replace(/^(?:me )?(?:(?:a|the|this|some) )?(?:(?:song|track|video)s? (?:called|named|of|by) )?/i, '').trim();
    const on = what.match(/^(.{2,}) (?:on|in|with) (youtube|spotify)$/i);
    return what.split(/\s+/).length > 10 ? null : { action: 'playthis', text: on ? on[1] : what };
  }],
  // Last, and only when the phone really has such an app: "open the door" goes to the AI.
  [`(?:open|launch|start) (?:the |my )?${NAME}`, (m) => ({ action: 'open', text: m[1].trim() })],
];

// Not \W: that also strips Hindi letters and vowel signs.
const FILLER = /^[^\p{L}\p{M}\p{N}+]*((hey|ok|okay)\s+)?(ultron[\s,.!]+)?((please|can you|could you)\s+)*|([\s,]+(please|ultron|sir))*[^\p{L}\p{M}\p{N}%]*$/giu;
const ON_PHONE = /\s+(on|in) (my |the |this )?(phone|mobile)$/i;

/** The command *said* is, or null when it is for the AI. *linked*: the PC does these, unless you say "on my phone". */

/** Turkish commands are deliberately whole-sentence matches, never model-generated actions. */
function turkishCommand(input: string): Command | null {
  const t = input.trim().replace(/^(?:dnz ai[, ]+|lütfen\s+)/iu, '').replace(/[.!?]+$/, '').trim();
  const s = t.toLocaleLowerCase('tr-TR');
  const fixed: Record<string, Command> = {
    'feneri aç': { action: 'torch', number: 1 }, 'feneri kapat': { action: 'torch', number: 0 },
    'fener aç': { action: 'torch', number: 1 }, 'fener kapat': { action: 'torch', number: 0 },
    'şarjım ne kadar': { action: 'battery' }, 'şarjım ne kadar kaldı': { action: 'battery' },
    'pil durumum ne': { action: 'battery' }, 'pil yüzdesi': { action: 'battery' },
    'sesi aç': { action: 'louder' }, 'sesi artır': { action: 'louder' }, 'sesi azalt': { action: 'quieter' },
    'sesi kıs': { action: 'quieter' }, 'sesi kapat': { action: 'volume', number: 0 },
    'müziği durdur': { action: 'pause' }, 'müziği devam ettir': { action: 'play' },
    'sonraki şarkı': { action: 'next' }, 'sonraki şarkıyı aç': { action: 'next' }, 'önceki şarkı': { action: 'previous' },
    'ayarları aç': { action: 'settings', text: 'main' },
    'wifi ayarlarını aç': { action: 'settings', text: 'wifi' }, 'wi-fi ayarlarını aç': { action: 'settings', text: 'wifi' },
    'bluetooth ayarlarını aç': { action: 'settings', text: 'bluetooth' },
    'ekran ayarlarını aç': { action: 'settings', text: 'display' },
    'pil ayarlarını aç': { action: 'settings', text: 'battery' },
  };
  if (Object.prototype.hasOwnProperty.call(fixed, s)) return fixed[s];
  let m = s.match(/^sesi\s+(?:yüzde\s*|%\s*)?(\d{1,3})(?:\s*%)?(?:'?(?:e|a|ye|ya))?\s+(?:ayarla|getir|yap)$/u);
  if (m) return Number(m[1]) <= 100 ? { action: 'volume', number: Number(m[1]) } : null;
  m = s.match(/^(?:saat\s+)?(\d{1,2})(?::(\d{2}))?(?:['’]?(?:e|a|ye|ya))?\s+alarm\s+kur$/u);
  if (m) { const h = Number(m[1]), minute = Number(m[2] ?? 0); return h < 24 && minute < 60 ? { action: 'alarm', hour: h, minute, text: '' } : null; }
  m = s.match(/^(\d{1,4})\s+(saniye|dakika|saat)(?:lik)?\s+(?:zamanlayıcı|sayaç)\s+(?:kur|başlat)$/u);
  if (m) { const n = Number(m[1]) * ({ saniye: 1, dakika: 60, saat: 3600 } as Record<string, number>)[m[2]]; return n >= 1 && n <= 86400 ? { action: 'timer', number: n } : null; }
  const dial = t.match(/^(\+?[\d ()-]{3,20})(?:['’](?:ı|i|u|ü))?\s+ara$/iu);
  if (dial) return { action: 'call', text: dial[1].replace(/[^\d+]/g, '') };
  const map = t.match(/^(?:haritalarda|google haritalar(?:'da|’da|da))\s+(.{2,100})\s+ara$/iu);
  if (map) return { action: 'mapssearch', text: map[1].trim() };
  const youtube = t.match(/^youtube(?:'da|’da| da|da)\s+(.{2,100})\s+ara$/iu);
  if (youtube) return { action: 'youtubesearch', text: youtube[1].trim() };
  const search = t.match(/^(?:google(?:'da|’da| da)|internette)\s+(.{2,100})\s+ara$/iu);
  if (search) return { action: 'websearch', text: search[1].trim() };
  const app = t.match(/^([\p{L}\p{M}\p{N} .&+-]{2,40})(?:['’](?:ı|i|u|ü|yı|yi|yu|yü))?\s+aç$/iu);
  if (app && !/\b(?:ve|sonra)\b/iu.test(app[1]) && !/(?:kapıyı|dosyayı|kilidi|hesabı)$/u.test(s.replace(/\s+aç$/, ''))) {
    const name = app[1].trim();
    const aliases: Record<string, string> = { 'youtube': 'YouTube', 'whatsapp': 'WhatsApp', 'galeriyi': 'Galeri', 'kamerayı': 'Kamera', 'hesap makinesini': 'Hesap Makinesi', 'hesap makinasını': 'Hesap Makinesi', 'hesap makinası': 'Hesap Makinesi' };
    return { action: 'open', text: aliases[name.toLocaleLowerCase('tr-TR')] ?? name };
  }
  return null;
}
 
export function parseCommand(said: string, linked = false, now = new Date()): Command | null {
  if (!linked) {
    const sms = said.trim().match(/^sms taslağı\s*:\s*(\+?\d{7,15})\s*\|\s*(.{1,300})$/iu);
    if (sms) return { action: 'smsdraft', text: sms[1] + '|' + sms[2].trim() };
    const share = said.trim().match(/^paylaşım taslağı\s*:\s*(.{1,300})$/iu);
    if (share) return { action: 'sharedraft', text: share[1].trim() };
    if (/^(?:sms|paylaşım) taslağı\s*:/iu.test(said.trim())) return null;
  }
  if (!linked) {
    const guided = said.trim().match(/^ekran (görevi|ai)\s*:\s*(.{2,120})$/iu);
    if (guided) return { action: guided[1].toLocaleLowerCase('tr-TR') === 'ai' ? 'screenguidedai' : 'screenguided', text: guided[2].trim() };
    if (/^ekran kontrolünü durdur[.!?]?$/iu.test(said.trim())) return { action: 'screenstop' };
    const screenKeys = said.trim().match(/^ekran hesabı\s*:\s*([0-9+*/=.\s×÷−-]{1,32})$/iu);
    if (screenKeys) {
      const text = screenKeys[1].replace(/\s/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
      return /^[0-9+*/=.-]{1,16}$/.test(text) ? { action: 'screenlab', text } : null;
    }
    if (/^ekran kontrolü ayarları[.!?]?$/iu.test(said.trim())) return { action: 'screenlabsettings' };
  }
  const words = said.trim().replace(FILLER, '');
  const phoneTr = /\s+telefonumda$/iu;
  if (!linked || phoneTr.test(words)) {
    const tr = turkishCommand(words.replace(phoneTr, '').trim());
    if (tr) return tr;
  }
  if (linked && !ON_PHONE.test(words)) return null;
  const text = words.replace(ON_PHONE, '').trim();
  for (const [pattern, act] of RULES) {
    const m = text.match(new RegExp(`^(?:${pattern})$`, 'iu'));
    const command = m && act(m, now);
    if (command) return command;
  }
  return null;
}

/** Does it. What Ultron says, or null when the phone can't (no such app): then the AI gets the sentence. */
export const runCommand = (c: Command, lang = 'en-US'): Promise<string | null> =>
  c.action === 'toofar' ? Promise.resolve(lang === 'tr-TR' ? 'Şimdilik en fazla 24 saat sonrasına hatırlatma kurabilirim.' : 'I can set reminders up to 24 hours ahead for now.') :
  invoke<{ said?: string }>('plugin:ultroncommand|run', { ...c, lang }).then((r) => r.said || null, () => null);


/** Explicit user requests only: bounded, all-or-nothing validation before any action.
 * A foreground handoff must be last; Android may suspend the assistant after launching another app.
 * No LLM output, shell commands, screen taps, or arbitrary intents enter this executor.
 */
export type TaskPlan = { commands: Command[]; error?: string };
const LOCAL_TASKS = new Set(['torch', 'battery', 'volume', 'louder', 'quieter', 'pause', 'play', 'next', 'previous']);
const HANDOFF_TASKS = new Set(['open', 'settings', 'websearch', 'youtubesearch', 'mapssearch', 'alarm', 'timer', 'call']);
export function parseTaskPlan(input: string, linked = false, now = new Date()): TaskPlan | null {
  if (linked || input.length > 600 || /^(?:(?:sms|paylaşım) taslağı|ekran (?:görevi|ai))\s*:/iu.test(input.trim())) return null;
  const text = input.trim().replace(/^(?:dnz ai[, ]+|lütfen\s+|önce\s+)+/iu, '');
  // Only explicit conjunctions or punctuation between complete commands.
  const parts = text.split(/(?:[,;]\s*(?:(?:ve\s+)?(?:ardından|sonra)\s+)?|\s+(?:ve sonra|ve ardından|ve|ardından|sonra)\s+)/iu)
    .map(p => p.trim().replace(/^(?:önce|sonra|ardından)\s+/iu, ''));
  if (parts.length < 2 || !parseCommand(parts[0], false, now)) return null;
  const fail = (error: string): TaskPlan => ({ commands: [], error });
  if (parts.length > 6 || parts.some(p => !p)) return fail('En fazla 6 açık komut verebilirsin. Hiçbir işlem yapılmadı.');
  const commands: Command[] = [];
  for (const part of parts) {
    const command = parseCommand(part, false, now);
    if (!command || !(LOCAL_TASKS.has(command.action) || HANDOFF_TASKS.has(command.action))) {
      return fail('Görevin tüm adımlarını güvenli biçimde anlayamadım. Hiçbir işlem yapılmadı.');
    }
    commands.push(command);
  }
  if (commands.slice(0, -1).some(c => HANDOFF_TASKS.has(c.action))) {
    return fail('Uygulama veya sistem ekranı açma komutunu sona koy. Android diğer ekrana geçince kalan adımları garanti edemem. Hiçbir işlem yapılmadı.');
  }
  return { commands };
}

export type TaskResult = { ok: boolean; said: string };
export type TaskRunner = (c: Command) => Promise<TaskResult>;
export const runTaskCommand: TaskRunner = async c => {
  try {
    const r = await invoke<{ ok?: boolean; said?: string }>('plugin:ultroncommand|run', { ...c, lang: 'tr-TR' });
    return { ok: r.ok === true, said: r.said || 'Telefon bu işlemi gerçekleştiremedi.' };
  } catch {
    return { ok: false, said: 'Telefon bu işlemi gerçekleştiremedi.' };
  }
};

export async function executeTaskPlan(plan: TaskPlan, signal: AbortSignal, runner: TaskRunner = runTaskCommand): Promise<string> {
  if (plan.error) return plan.error;
  const results: string[] = [];
  for (let i = 0; i < plan.commands.length; i++) {
    if (signal.aborted) return 'Görev durduruldu. ' + results.join(' ');
    const result = await runner(plan.commands[i]).catch(() => ({ ok: false, said: 'İşlem başarısız.' }));
    results.push((i + 1) + '. ' + result.said);
    if (signal.aborted) return 'Görev durduruldu. ' + results.join(' ');
    if (!result.ok) return results.join(' ') + ' Görev burada durdu. Kalan adımlar çalıştırılmadı.';
  }
  return results.join(' ');
}
