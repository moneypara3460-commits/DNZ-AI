import { describe, expect, it } from 'vitest';
import { LAB_ROLES, readExperiment, runLocalLab, type LabMessage } from './dnzLab';

describe('DNZ phone LAB', () => {
  it('collects exactly three text reports in order', async () => {
    const seen: LabMessage[][] = [];
    const reports = await runLocalLab('Bir öneri', async function* (messages) {
      seen.push(messages);
      yield 'Metin raporu';
    }, new AbortController().signal, () => {});
    expect(reports.map(r => r.role)).toEqual(LAB_ROLES.map(r => r.id));
    expect(seen).toHaveLength(3);
    expect(JSON.parse(seen[2][1].content).prior_reports).toHaveLength(2);
  });

  it('stops before another role on cancellation', async () => {
    const controller = new AbortController();
    let calls = 0;
    await expect(runLocalLab('Görev', async function* () {
      calls++;
      yield 'Rapor';
    }, controller.signal, () => controller.abort())).rejects.toBeDefined();
    expect(calls).toBe(1);
  });

  it('rejects oversized and empty replies', async () => {
    for (const text of ['', 'x'.repeat(4001)]) {
      await expect(runLocalLab('Görev', async function* () { yield text; },
        new AbortController().signal, () => {})).rejects.toThrow();
    }
  });

  it('uses only fixed binary case scores, not claimed aggregate', () => {
    const scores = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['tr-0' + (i + 1), i === 0 ? 0 : 1]));
    const report = { suite: 'dnz-turkish-smoke-v1', scores, score_mean: 1 };
    expect(readExperiment(JSON.stringify(report))).toEqual({ score: 0.875, cases: 8 });
    expect(() => readExperiment(JSON.stringify({ ...report, scores: { ...scores, extra: 1 } }))).toThrow();
    expect(() => readExperiment('x'.repeat(100001))).toThrow();
  });
});
