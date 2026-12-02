import { describe, expect, it } from 'vitest';
import { completedCount, completionPercent, csvCell, parseProgress, remainingCost } from './progress';
const tasks = [{ id: 'a' }, { id: 'b' }] as never[];
describe('progress data', () => {
  it('imports only known task IDs and rejects wrong schema versions', () => {
    const result = parseProgress(JSON.stringify({ schemaVersion: 1, completedTaskIds: ['a', 'unknown'], taskNotes: {}, updatedAt: 'now' }), ['a', 'b']);
    expect(result.reviewedTaskIds).toEqual(['a']);
    expect(result.schemaVersion).toBe(4);
    expect(() => parseProgress('{"schemaVersion":5}', ['a'])).toThrow();
  });
  it('restores only known components and supported statuses', () => {
    const result = parseProgress(JSON.stringify({ schemaVersion: 2, completedTaskIds: [], taskNotes: {}, componentStatuses: { 'HW-1': 'Installed', 'HW-2': 'Invented', unknown: 'Ordered' } }), [], ['HW-1', 'HW-2']);
    expect(result.componentStatuses).toEqual({ 'HW-1': 'Installed' });
  });
  it('round-trips verified component details and speaker measurements', () => {
    const raw = JSON.stringify({ schemaVersion: 3, completedTaskIds: [], taskNotes: {}, componentStatuses: {}, componentDetails: { 'HW-1': { ownedQty: 1, priceEur: 42, supplier: 'EU', priceVerified: '2026-10-31' } }, speakerMatrix: { Tweeter: ['A', '', '', '', '', ''] } });
    const restored = parseProgress(raw, [], ['HW-1']);
    expect(restored.componentDetails['HW-1'].priceEur).toBe(42);
    expect(restored.speakerMatrix.Tweeter).toEqual(['A', ...Array(9).fill('')]);
  });
  it('escapes CSV formulas and quotes', () => {
    expect(csvCell('=1+1')).toBe('"\'=1+1"');
    expect(csvCell('a"b')).toBe('"a""b"');
  });
  it('calculates task progress and known remaining cost', () => {
    expect(completedCount(tasks, ['a'])).toBe(1);
    expect(completionPercent(tasks, ['a'])).toBe(50);
    expect(remainingCost([{ priceEur: 10, requiredQty: 2, ownedQty: 1 }, { priceEur: null, requiredQty: 1, ownedQty: 0 }])).toBe(10);
  });
});

describe('v4 backups', () => {
  const old = { schemaVersion: 3, completedTaskIds: ['a'], taskNotes: { a: 'Check wiring' },
    componentStatuses: {}, componentDetails: {}, speakerMatrix: { LF: ['FL', '', '', '', '', ''] } };
  it('migrates checkmarks to review records and preserves measurements through export/import', () => {
    const p = parseProgress(JSON.stringify(old), ['a'], ['HW-1']);
    expect(p.reviewedTaskIds).toEqual(['a']);
    expect(p).not.toHaveProperty('completedTaskIds');
    p.componentDetails['HW-1'] = { requiredQty: 4, url: 'https://example.org/quote', compatibilityNotes: 'Check PCB' };
    p.commissioning['Before measurements'] = 'reference only';
    expect(parseProgress(JSON.stringify(p), ['a'], ['HW-1'])).toEqual(p);
  });

  it('rejects unknown schemas and unsafe values without interpreting imported links as executable URLs', () => {
    const p = parseProgress(JSON.stringify({ ...old, componentDetails: { 'HW-1': {
      requiredQty: -9, priceEur: -1, url: 'javascript:alert(1)', priceVerified: '2026-02-31', supplier: 'EU' } } }), ['a'], ['HW-1']);
    expect(p.componentDetails).toEqual({ 'HW-1': { supplier: 'EU' } });
    expect(() => parseProgress('[]', [])).toThrow();
    expect(() => parseProgress(JSON.stringify({ ...p, speakerMatrix: [] }), [])).toThrow();
    expect(() => parseProgress(JSON.stringify({ ...p, commissioning: null }), [])).toThrow();
  });
});
