import { rnd, type Rng } from '@/shared/core/rng';
import type { Operation, Question, Settings } from './types';

/**
 * 出题：保持原版规则，只有加法里的 0 加数被收紧。
 * - 减法：50% 概率出（开启时），被减数 0~10；入门减数 0~5 且不超过被减数，进阶 0~被减数
 * - 加法：入门 0~10 + 0~5（两项随机换序），进阶 0~10 + 0~10；
 *   但两个加数默认都不为 0，只有约 3% 的题会出现一个 0 加数，且不会两项同时为 0
 * - 与上一题完全相同则最多重试 4 次
 */

/** 加法里出现 0 加数的概率 */
export const ZERO_ADDEND_RATE = 0.03;

export function generateQuestion(settings: Settings, rng: Rng, lastKey = ''): Question {
  let a = 0;
  let b = 0;
  let op: Operation = '+';
  let answer = 0;
  let key = '';

  for (let attempt = 0; attempt < 5; attempt++) {
    const useSub = settings.subMode > 0 && rng.next() < 0.5;
    if (useSub) {
      a = rnd(rng, 11);
      b = settings.subMode === 1 ? rnd(rng, Math.min(5, a) + 1) : rnd(rng, a + 1);
      op = '−';
      answer = a - b;
    } else {
      const aMax = 10;
      const bMax = settings.addLevel === 1 ? 5 : 10;
      // 至多一项为 0：抽中 3% 才让某一项归零，另一项取非零
      const zeroAt = rng.next() < ZERO_ADDEND_RATE ? (rng.next() < 0.5 ? 'a' : 'b') : '';
      a = zeroAt === 'a' ? 0 : 1 + rnd(rng, aMax);
      b = zeroAt === 'b' ? 0 : 1 + rnd(rng, bMax);
      if (settings.addLevel === 1 && rng.next() < 0.5) {
        const t = a;
        a = b;
        b = t;
      }
      op = '+';
      answer = a + b;
    }
    key = `${op} ${a},${b}`;
    if (key !== lastKey) break;
  }

  return { a, b, op, answer, key };
}
