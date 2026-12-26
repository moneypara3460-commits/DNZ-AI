import { expect, it, vi } from 'vitest';
vi.mock('./brain', () => ({ answer: vi.fn(), gemmaState: vi.fn() }));
import { decodeModelPlan, describeModelPlan, isPlanApproval, isPlanCancel, modelPlanRequest } from './task-planner';

it('accepts only bounded structured plans and previews their actual parameters', () => {
  const plan = decodeModelPlan('[{"action":"torch","number":1},{"action":"volume","number":40},{"action":"open","text":"Instagram"}]');
  expect(plan?.commands).toHaveLength(3);
  expect(describeModelPlan(plan!)).toBe('1. Feneri aç\n2. Medya sesini yüzde 40 yap\n3. Instagram uygulamasını aç');
});
it.each([
  '[]', 'not json', '[{"action":"call","text":"123"}]', '[{"action":"shell","text":"anything"}]',
  '[{"action":"torch","number":2}]', '[{"action":"battery","text":"extra"}]',
  '[{"action":"volume","number":101}]', '[{"action":"volume","number":20.5}]',
  '[{"action":"open","text":"https://example.com"}]', '[{"action":"open","text":"Instagram"},{"action":"battery"}]',
  '[{"action":"battery"},{"action":"battery"},{"action":"battery"},{"action":"battery"},{"action":"battery"},{"action":"battery"},{"action":"battery"}]',
])('rejects untrusted output %s', raw => expect(decodeModelPlan(raw)).toBeNull());
it('requires explicit planning and exact approval or cancellation', () => {
  expect(modelPlanRequest('Görev planla: Biraz ışık lazım')).toBe('Biraz ışık lazım');
  expect(modelPlanRequest('Biraz ışık lazım')).toBeNull();
  expect(isPlanApproval('planı onayla')).toBe(true);
  expect(isPlanApproval('planı onayla ve mesaj gönder')).toBe(false);
  expect(isPlanCancel('planı iptal et')).toBe(true);
});
