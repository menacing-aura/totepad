import { describe, expect, it } from 'vitest';
import { replaceLiteral, goalProgress, isReminderDue, formatTimer, transformText, writingInsights } from '../lib/writing-tools';
describe('writing tools', () => {
  it('changes selected text case', () => {
    expect(transformText('Hello WORLD', 'uppercase')).toBe('HELLO WORLD');
    expect(transformText('Hello WORLD', 'lowercase')).toBe('hello world');
    expect(transformText('hello WORLD', 'title')).toBe('Hello World');
  });
  it('cleans extra spaces without removing line breaks', () => {
    expect(transformText('  one   two\n\n three\t four ', 'spaces')).toBe('one two\n\nthree four');
  });
  it('counts writing insights and estimates speaking time', () => {
    expect(writingInsights('Ideas grow. Ideas inspire!\nWrite ideas.')).toMatchObject({words:6,sentences:3,paragraphs:2,averageSentence:2,speakingSeconds:3,frequent:[['ideas',3]]});
    expect(writingInsights('')).toMatchObject({words:0,sentences:0,paragraphs:0,averageSentence:0,speakingSeconds:0,frequent:[]});
  });
  it('excludes common words and sorts repeated words by count', () => {
    expect(writingInsights('the the notes notes plans plans plans').frequent).toEqual([['plans',3],['notes',2]]);
  });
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
