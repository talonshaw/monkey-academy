import { describe, expect, it } from 'vitest';
import { seededRng } from '@/shared/core/rng';
import { generateQuestion, ZERO_ADDEND_RATE } from './question';
import { DEFAULT_SETTINGS } from './settings';
import type { AddLevel, SubMode } from './types';

const settingsOf = (addLevel: AddLevel, subMode: SubMode = 0) => ({
  ...DEFAULT_SETTINGS,
  addLevel,
  subMode,
});

const questions = (addLevel: AddLevel, subMode: SubMode, count: number) => {
  const rng = seededRng(2026);
  const settings = settingsOf(addLevel, subMode);
  return Array.from({ length: count }, () => generateQuestion(settings, rng));
};

describe('加法出题：0 加数被收紧', () => {
  it('0 加数只占约 3%，其余题目两个加数都不为 0', () => {
    const plus = questions(2, 0, 4000);
    const withZero = plus.filter((q) => q.a === 0 || q.b === 0);
    const rate = withZero.length / plus.length;

    expect(withZero.length).toBeGreaterThan(0);
    expect(rate).toBeGreaterThan(ZERO_ADDEND_RATE / 3);
    expect(rate).toBeLessThan(ZERO_ADDEND_RATE * 2.2);
  });

  it('不会出现两个加数同时为 0', () => {
    for (const level of [1, 2] as const) {
      const list = questions(level, 0, 2000);
      expect(list.every((q) => !(q.a === 0 && q.b === 0))).toBe(true);
    }
  });

  it('加数边界不变：入门 0~10 与 0~5（可换序），进阶 0~10 与 0~10', () => {
    const easy = questions(1, 0, 2000);
    expect(Math.max(...easy.map((q) => Math.max(q.a, q.b)))).toBe(10);
    expect(Math.max(...easy.map((q) => Math.min(q.a, q.b)))).toBe(5);
    expect(easy.every((q) => q.a <= 10 && q.b <= 10)).toBe(true);
    expect(Math.min(...easy.map((q) => Math.min(q.a, q.b)))).toBe(0);

    const hard = questions(2, 0, 2000);
    expect(Math.max(...hard.map((q) => q.a))).toBe(10);
    expect(Math.max(...hard.map((q) => q.b))).toBe(10);
    expect(Math.min(...hard.map((q) => Math.min(q.a, q.b)))).toBe(0);
  });

  it('答案始终等于两数之和，且不再出 0 + 0', () => {
    for (const q of questions(2, 0, 1000)) {
      expect(q.answer).toBe(q.a + q.b);
      expect(q.a + q.b).toBeGreaterThan(0);
    }
  });
});

describe('减法出题：规则未改动', () => {
  it('入门减数不超过被减数，进阶同理，且都可能出现 0 减数', () => {
    const easy = questions(2, 1, 1200).filter((q) => q.op === '−');
    expect(easy.length).toBeGreaterThan(300);
    expect(easy.every((q) => q.b <= Math.min(5, q.a))).toBe(true);
    expect(easy.some((q) => q.b === 0)).toBe(true);

    const hard = questions(2, 2, 1200).filter((q) => q.op === '−');
    expect(hard.length).toBeGreaterThan(300);
    expect(hard.every((q) => q.b <= q.a)).toBe(true);
    expect(hard.every((q) => q.answer === q.a - q.b)).toBe(true);
    expect(hard.some((q) => q.a === 0)).toBe(true);
  });
});
