import { expect, it, vi } from 'vitest';
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('./brain', () => ({ answer: vi.fn(), gemmaState: vi.fn() }));
import { localMemoryCommand, memoryQuestion, type MemoryStore } from './local-memory';
it('explicitly stores, lists, deduplicates and removes notes', async () => {
  let data: string[] = [];
  const store: MemoryStore = { read: async () => data, write: async items => { data = items; } };
  expect(await localMemoryCommand('Ben Deniz', store)).toBeNull();
  expect(await localMemoryCommand('Hatırla: Kahveyi sade severim', store)).toContain('kaydedildi');
  await localMemoryCommand('Hatırla: Kahveyi sade severim', store);
  expect(data).toHaveLength(1);
  expect(await localMemoryCommand('Hafızamı göster', store)).toContain('Kahveyi sade severim');
  await localMemoryCommand('Tüm hafızamı sil', store, false);
  expect(data).toHaveLength(1);
  await localMemoryCommand('Hafızadan sil: Kahveyi sade severim', store);
  expect(data).toEqual([]);
  expect(memoryQuestion('Hafızamdan cevapla: Ne severim?')).toBe('Ne severim?');
});
it('rejects secrets and reports write failure', async () => {
  const write = vi.fn(async () => { throw new Error('keystore'); });
  const store = { read: async () => [], write };
  expect(await localMemoryCommand('Hatırla: parolam gizli', store)).toContain('saklamıyorum');
  expect(write).not.toHaveBeenCalled();
  expect(await localMemoryCommand('Hatırla: Kahve severim', store)).toContain('başarısız');
});
