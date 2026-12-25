import { afterEach, expect, it, vi } from 'vitest';
import { describePhoneCommand, parseTurkishPhoneCommand, requestPhoneApproval } from './phoneControl';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it.each([
  ['El fenerini aç', { action: 'torch', number: 1 }],
  ['Feneri kapat', { action: 'torch', number: 0 }],
  ['Sesi yüzde 40 yap', { action: 'volume', number: 40 }],
  ['Saat 07:30 alarm kur', { action: 'alarm', hour: 7, minute: 30, text: '' }],
  ['5 dakika zamanlayıcı kur', { action: 'timer', number: 300 }],
  ['WhatsApp aç', { action: 'open', text: 'WhatsApp' }],
  ['Wi-Fi ayarlarını aç', { action: 'settings', text: 'wifi' }],
  ['Pil durumunu söyle', { action: 'battery' }],
])('parses %s', (input, expected) => expect(parseTurkishPhoneCommand(input)).toEqual(expected));

it.each(['Sesi yüzde 150 yap', '25:90 alarm kur', '0 saniye sayaç kur',
  'WhatsApp aç ve mesaj gönder', 'Güvenliği kapat', 'Pilot aç', 'constructor aç', ''])('rejects %s', input => {
  expect(parseTurkishPhoneCommand(input)).toBeNull();
});

it('preserves explicit local routing when linked', () => {
  expect(parseTurkishPhoneCommand('El fenerini aç', true)).toBeNull();
  expect(parseTurkishPhoneCommand('Telefonumda el fenerini aç', true)).toEqual({ action: 'torch', number: 1 });
});

it('describes the exact volume and alarm', () => {
  expect(describePhoneCommand({ action: 'volume', number: 40 })).toContain('%40');
  expect(describePhoneCommand({ action: 'alarm', hour: 7, minute: 5 })).toContain('07:05');
});

function fakeDocument() {
  const doc = new EventTarget() as EventTarget & { visibilityState: string };
  doc.visibilityState = 'visible';
  vi.stubGlobal('document', doc);
  return doc;
}

it('only approves once, and only after an explicit decision', async () => {
  fakeDocument();
  const show = vi.fn();
  const pending = requestPhoneApproval('Test', new AbortController().signal, show);
  const entry = show.mock.calls[0][0];
  entry.decide(true);
  entry.decide(false);
  expect(await pending).toBe(true);
  expect(show).toHaveBeenCalledTimes(2);
});

it('cancels on timeout, abort or backgrounding', async () => {
  const doc = fakeDocument();
  vi.useFakeTimers();
  const show = vi.fn();
  const controller = new AbortController();
  const pending = requestPhoneApproval('Test', controller.signal, show, 10);
  await vi.advanceTimersByTimeAsync(10);
  expect(await pending).toBe(false);
  const aborted = requestPhoneApproval('Test', controller.signal, show);
  controller.abort();
  expect(await aborted).toBe(false);
  const hidden = requestPhoneApproval('Test', new AbortController().signal, show);
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  expect(await hidden).toBe(false);
});
