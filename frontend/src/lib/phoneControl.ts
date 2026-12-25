import type { Command } from './commands';

const APPS: Record<string, string> = {
  whatsapp: 'WhatsApp', youtube: 'YouTube', instagram: 'Instagram',
  chrome: 'Chrome', galeri: 'Galeri', hesapmakinesi: 'Hesap Makinesi',
  takvim: 'Takvim', gmail: 'Gmail', haritalar: 'Haritalar',
};
const SETTINGS: Record<string, string> = {
  '': 'main', wifi: 'wifi', 'wi-fi': 'wifi', bluetooth: 'bluetooth',
  ekran: 'display', ses: 'sound', pil: 'battery', depolama: 'storage',
};

export function parseTurkishPhoneCommand(input: string, linked = false): Command | null {
  let text = input.normalize('NFC').toLocaleLowerCase('tr-TR').trim()
    .replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
  const local = /^(telefonumda|telefonda) /.test(text);
  if (linked && !local) return null;
  text = text.replace(/^(telefonumda|telefonda) /, '').replace(/^lütfen /, '');
  if (/^(el fenerini|feneri|flaşı) (aç|kapat)$/.test(text)) {
    return { action: 'torch', number: text.endsWith('aç') ? 1 : 0 };
  }
  if (/^(müziği durdur|müziği duraklat)$/.test(text)) return { action: 'pause' };
  if (text === 'müziği devam ettir') return { action: 'play' };
  if (text === 'sonraki şarkıya geç') return { action: 'next' };
  if (text === 'önceki şarkıya geç') return { action: 'previous' };
  if (/^(pilim kaç|şarjım kaç|pil durumunu söyle)$/.test(text)) return { action: 'battery' };
  let match = text.match(/^sesi (?:yüzde )?(\d{1,3})(?: ?%)?(?: yap| ayarla|ye ayarla|e ayarla)$/);
  if (match) return Number(match[1]) <= 100 ? { action: 'volume', number: Number(match[1]) } : null;
  if (text === 'sesi kapat') return { action: 'volume', number: 0 };
  if (text === 'sesi artır') return { action: 'louder' };
  if (text === 'sesi azalt') return { action: 'quieter' };
  match = text.match(/^(?:saat )?(\d{1,2})[:.](\d{2})(?:['’]?(?:e|a))? alarm kur$/);
  if (match) {
    const hour = Number(match[1]), minute = Number(match[2]);
    return hour <= 23 && minute <= 59 ? { action: 'alarm', hour, minute, text: '' } : null;
  }
  match = text.match(/^(\d{1,4}) (saniye|dakika|saat)(?:lik|lık)? (?:sayaç|zamanlayıcı) (?:kur|başlat)$/);
  if (match) {
    const number = Number(match[1]) * (({ saniye: 1, dakika: 60, saat: 3600 } as Record<string, number>)[match[2]] ?? 0);
    return number >= 1 && number <= 86400 ? { action: 'timer', number } : null;
  }
  match = text.match(/^(?:(wifi|wi-fi|bluetooth|ekran|ses|pil|depolama) )?ayarlarını aç$/);
  if (match || text === 'ayarları aç') return { action: 'settings', text: SETTINGS[match?.[1] ?? ''] };
  match = text.match(/^(.{1,40}?)\s*(?:['’](?:ı|i|u|ü|yı|yi|yu|yü))? aç$/);
  const name = match?.[1].replace(/\s/g, '') ?? '';
  if (Object.prototype.hasOwnProperty.call(APPS, name)) return { action: 'open', text: APPS[name] };
  return null;
}

export function describePhoneCommand(c: Command): string {
  switch (c.action) {
    case 'torch': return c.number === 1 ? 'El fenerini aç' : 'El fenerini kapat';
    case 'volume': return 'Medya sesini %' + c.number + ' olarak ayarla';
    case 'louder': return 'Medya sesini artır';
    case 'quieter': return 'Medya sesini azalt';
    case 'battery': return 'Pil durumunu oku';
    case 'open': return 'Uygulamayı aç: ' + c.text;
    case 'settings': return 'Android ayar sayfasını aç: ' + c.text;
    case 'alarm': case 'remindat':
      return 'Alarm/hatırlatıcı: ' + String(c.hour).padStart(2, '0') + ':' + String(c.minute).padStart(2, '0') + (c.text ? ' — ' + c.text : '');
    case 'timer': case 'remindin':
      return 'Zamanlayıcı/hatırlatıcı: ' + c.number + ' saniye' + (c.text ? ' — ' + c.text : '');
    case 'pause': return 'Müziği duraklat';
    case 'play': return 'Müziği devam ettir';
    case 'next': return 'Sonraki parçaya geç';
    case 'previous': return 'Önceki parçaya geç';
    case 'call': return 'Telefon arama ekranını aç: ' + c.text + ' (aramayı sen başlatırsın)';
    case 'playthis': return 'Medya uygulamasında ara: ' + c.text;
    case 'toofar': return 'Hatırlatıcı süre sınırını göster';
    default: return 'Telefon işlemi: ' + c.action;
  }
}

type Approval = { label: string; decide: (ok: boolean) => void };
/** Single-use approval; no persistence, no voice approval or background execution. */
export function requestPhoneApproval(
  label: string,
  signal: AbortSignal,
  show: (approval: Approval | null) => void,
  timeoutMs = 30_000,
): Promise<boolean> {
  return new Promise(resolve => {
    if (signal.aborted || document.visibilityState === 'hidden') return resolve(false);
    let done = false;
    const cancel = () => decide(false);
    const visibility = () => { if (document.visibilityState === 'hidden') cancel(); };
    const decide = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      document.removeEventListener('visibilitychange', visibility);
      show(null);
      resolve(ok && !signal.aborted && document.visibilityState !== 'hidden');
    };
    const timer = setTimeout(cancel, timeoutMs);
    signal.addEventListener('abort', cancel, { once: true });
    document.addEventListener('visibilitychange', visibility);
    show({ label, decide });
  });
}
