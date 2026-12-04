import { describe, expect, it } from 'vitest';
import { buildCountPrompt, parseCounts } from './count';

describe('photo counting', () => {
  it('keeps only known kinds and sane numbers', () => {
    const r = parseCounts('Sure!\n{"counts":{"square":12.4,"triEq":"4","bogus":9,"rect":-2,"arch":0},"note":"得個大概"}');
    expect(r.counts).toEqual({ square: 12, triEq: 4 });
    expect(r.note).toBe('得個大概');
  });
  it('lists every kind in the prompt', () => {
    expect(buildCountPrompt()).toContain('"spiral"');
    expect(buildCountPrompt()).toContain('photo.jpg');
  });
  it('rejects a reply without JSON', () => {
    expect(() => parseCounts('no idea')).toThrow();
  });
});
