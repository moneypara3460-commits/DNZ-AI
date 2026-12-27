import { expect, it, vi } from 'vitest';
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('./brain', () => ({ gemmaState: vi.fn(), answer: vi.fn() }));
import { invoke } from '@tauri-apps/api/core';
import { answer, gemmaState } from './brain';
import { analyzeSelectedScreen } from './screen-analysis';
it('requires a ready local model and never invokes a cloud fallback', async () => {
  vi.mocked(gemmaState).mockResolvedValue({ state: 'none', done: 0, lowMemory: false });
  expect(await analyzeSelectedScreen('', new AbortController().signal)).toContain('Gemma');
  expect(invoke).not.toHaveBeenCalled();
  expect(answer).not.toHaveBeenCalled();
  vi.mocked(gemmaState).mockResolvedValue({ state: 'ready', done: 1, lowMemory: false });
  vi.mocked(invoke).mockResolvedValue({ image: 'abc' });
  vi.mocked(answer).mockImplementation(async function* () { yield 'Ekran açıklaması'; });
  expect(await analyzeSelectedScreen('Ne var?', new AbortController().signal)).toBe('Ekran açıklaması');
  expect(vi.mocked(answer).mock.calls[0]?.[0]).toEqual({ name: 'Gemma' });
  expect(vi.mocked(answer).mock.calls[0]?.[2]).toBe('data:image/jpeg;base64,abc');
});

it('requests an explicit one-frame capture and keeps analysis local',async()=>{
 vi.mocked(gemmaState).mockResolvedValue({state:'ready',done:1,lowMemory:false});
 vi.mocked(invoke).mockResolvedValue({image:'abc'});
 vi.mocked(answer).mockImplementation(async function*(){yield 'Yerel kare';});
 expect(await analyzeSelectedScreen('',new AbortController().signal,true)).toBe('Yerel kare');
 expect(invoke).toHaveBeenLastCalledWith('plugin:ultronbrain|screenlive');
 expect(vi.mocked(answer).mock.lastCall?.[0]).toEqual({name:'Gemma'});
});
