import { describe, expect, it } from 'vitest';
import { addScore } from './scoring';

describe('通用计分框架', () => {
  it('累加积分并同步最高分', () => {
    expect(addScore(0, 100, 30, false)).toEqual({ score: 30, best: 100, newRecord: false });
    expect(addScore(50, 60, 5, false)).toEqual({ score: 55, best: 60, newRecord: false });
  });

  it('首次超过已有最高分才算新纪录，且只庆祝一次', () => {
    expect(addScore(100, 100, 10, false).newRecord).toBe(true);
    expect(addScore(110, 110, 10, true).newRecord).toBe(false);
  });

  it('没有历史最高分时不算新纪录', () => {
    expect(addScore(0, 0, 50, false)).toEqual({ score: 50, best: 50, newRecord: false });
  });
});
