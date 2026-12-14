import { describe, expect, it } from 'vitest';
import { replaceLiteral, goalProgress, isReminderDue, formatTimer } from '../lib/writing-tools';
describe('writing tools', () => {
  it('replaces literal text without interpreting regex syntax', () => {
    expect(replaceLiteral('a.b a.b', 'a.b', '$1')).toEqual({text: '$1 $1', count: 2});
    expect(replaceLiteral('abc', '', 'x')).toEqual({text: 'abc', count: 0});
  });
  it('caps goal progress and handles disabled goals', () => {
    expect(goalProgress(250, 500)).toBe(50);
    expect(goalProgress(600, 500)).toBe(100);
    expect(goalProgress(12, 0)).toBe(0);
  });
  it('only marks reached valid reminder dates as due', () => {
    const now = Date.parse('2026-12-14T21:00:00Z');
    expect(isReminderDue('2026-12-14T20:00:00Z', now)).toBe(true);
    expect(isReminderDue('2026-12-14T22:00:00Z', now)).toBe(false);
    expect(isReminderDue(null, now)).toBe(false);
  });
  it('formats focus countdowns', () => {
    expect(formatTimer(1500)).toBe('25:00');
    expect(formatTimer(59)).toBe('00:59');
  });
});
