import { answer, gemmaState } from './brain';
import type { Command, TaskPlan } from './commands';

/** Local model proposes data only. No history, cloud, camera or arbitrary native calls. */
const PROMPT = 'Türkçe telefon görevlerini JSON dizisine çevir. Sadece şu araçlar: {"action":"torch","number":0 veya 1}, {"action":"volume","number":0..100}, {"action":"battery"}, {"action":"louder"}, {"action":"quieter"}, {"action":"pause"}, {"action":"play"}, {"action":"next"}, {"action":"previous"}, {"action":"open","text":"uygulama adı"}. En fazla 6 adım. Uygulama açma sadece son adım olabilir. Kullanıcının istemediği işlem ekleme. Mesaj, ödeme, arama, dosya, hesap, şifre veya ekran kontrolü istenirse [] döndür. Yalnızca geçerli JSON, açıklama ve markdown yok. Örnek: biraz ışık lazım ve sesi yarıya indir -> [{"action":"torch","number":1},{"action":"volume","number":50}].';
const NO_ARGS = new Set(['battery', 'louder', 'quieter', 'pause', 'play', 'next', 'previous']);

export function decodeModelPlan(raw: string): TaskPlan | null {
  if (raw.length > 1600) return null;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(data) || data.length < 1 || data.length > 6) return null;
  const commands: Command[] = [];
  for (const [index, item] of data.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const { action, number, text } = item as Record<string, unknown>;
    if (typeof action !== 'string') return null;
    const keys = Object.keys(item).sort().join(',');
    if (NO_ARGS.has(action) && keys === 'action') commands.push({ action });
    else if (action === 'torch' && keys === 'action,number' && (number === 0 || number === 1)) commands.push({ action, number });
    else if (action === 'volume' && keys === 'action,number' && typeof number === 'number' && Number.isInteger(number) && number >= 0 && number <= 100) commands.push({ action, number });
    else if (action === 'open' && keys === 'action,text' && index === data.length - 1 &&
      typeof text === 'string' && /^[\p{L}\p{M}\p{N} .&+_-]{2,40}$/u.test(text) && text.trim() === text) commands.push({ action, text });
    else return null;
  }
  return { commands };
}

const LABELS: Record<string, string> = {
  battery: 'Pil seviyesini öğren', louder: 'Medya sesini artır', quieter: 'Medya sesini azalt',
  pause: 'Müziği duraklat', play: 'Müziği devam ettir', next: 'Sonraki şarkı komutunu gönder', previous: 'Önceki şarkı komutunu gönder',
};
export function describeModelPlan(plan: TaskPlan): string {
  return plan.commands.map((c, i) => {
    const label = c.action === 'torch' ? (c.number === 1 ? 'Feneri aç' : 'Feneri kapat')
      : c.action === 'volume' ? 'Medya sesini yüzde ' + c.number + ' yap'
      : c.action === 'open' ? c.text + ' uygulamasını aç' : LABELS[c.action];
    return (i + 1) + '. ' + label;
  }).join('\n');
}

export const isPlanApproval = (text: string) => text.trim().toLocaleLowerCase('tr-TR') === 'planı onayla';
export const isPlanCancel = (text: string) => text.trim().toLocaleLowerCase('tr-TR') === 'planı iptal et';
export function modelPlanRequest(text: string): string | null {
  const match = text.trim().match(/^görev planla\s*:\s*([\s\S]+)$/iu);
  return match && match[1].length <= 400 ? match[1] : null;
}

export async function proposeLocalPlan(request: string, signal: AbortSignal): Promise<TaskPlan | null> {
  if (signal.aborted || (await gemmaState()).state !== 'ready' || signal.aborted) return null;
  const both = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
  let raw = '';
  try {
    for await (const delta of answer({ name: 'Gemma' }, [{ role: 'system', content: PROMPT }, { role: 'user', content: request }], null, both)) {
      raw += delta;
      if (raw.length > 1600) return null;
    }
    return both.aborted ? null : decodeModelPlan(raw);
  } catch { return null; }
}
