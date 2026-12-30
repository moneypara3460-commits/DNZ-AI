import { invoke } from '@tauri-apps/api/core';

// CX007 hardware protocol is unverified. No socket, flight actuator, or motor packet exists in this lab.
export const AIR_HARDWARE_LOCK = true as const;
export type AirCommand = 'status' | 'wifi' | 'blocked';
export type SimState = 'grounded' | 'hovering' | 'stopped';
export type SimAction = 'takeoff' | 'land' | 'stop' | 'reset';

export function simulateAir(state: SimState, action: SimAction): SimState {
  if (action === 'stop') return 'stopped';
  if (action === 'reset') return 'grounded';
  if (state === 'stopped') return state;
  return action === 'takeoff' ? 'hovering' : 'grounded';
}

export function parseAir(text: string): AirCommand | null {
  // Turkish casing turns ASCII AIR into aır and WIFI into wıfı; normalize only the English labels.
  const s = text.trim().toLocaleLowerCase('tr-TR').replace(/(^|\s)a[ıi]r(?=\s|$|[.!?])/gu, '$1air').replace(/(^|\s)w[ıi]-?f[ıi](?=\s|$|[.!?])/gu, '$1wifi').replace(/\s+/gu, ' ').replace(/[.!?]+$/, '').trim();
  if (!/^(?:dnz\s+air|drone|dron)(?:\s|$)/u.test(s)) return null;
  if (/^(?:dnz\s+air|drone|dron)(?:\s+(?:durum|durumu|bağlantı|bağlantı durumu))?$/u.test(s)) return 'status';
  if (/^(?:dnz\s+air|drone|dron)\s+(?:wi-fi|wifi)\s+(?:ayarları|ayarlarını aç)$/u.test(s)) return 'wifi';
  return 'blocked';
}

export async function airReply(command: AirCommand): Promise<string> {
  if (command === 'blocked') return 'Gerçek drone kontrolü kilitli. DNZ AIR ekranındaki simülasyonu kullanabilirsin. Hiçbir uçuş komutu gönderilmedi.';
  try {
    const r = await invoke<{said?: string}>('plugin:ultroncommand|run', command === 'wifi'
      ? {action:'settings',text:'wifi',lang:'tr-TR'}
      : {action:'airstatus',lang:'tr-TR'});
    return r.said || 'Bağlantı durumu doğrulanamadı. Uçuş kilitli.';
  } catch {
    return 'Android bağlantı bilgisi alınamadı. Uçuş kilitli.';
  }
}
