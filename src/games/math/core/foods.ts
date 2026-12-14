import { rnd, type Rng } from '@/shared/core/rng';
import type { Food } from './types';

/** 食物库：集满五个圈随机奖励，抽完一轮前不重复 */
const FOOD_DEFS: ReadonlyArray<Omit<Food, 'index'>> = [
  { emoji: '🍌', label: '香蕉', rare: false },
  { emoji: '🍎', label: '苹果', rare: false },
  { emoji: '🍇', label: '葡萄', rare: false },
  { emoji: '🍰', label: '蛋糕', rare: true },
  { emoji: '🍓', label: '草莓', rare: false },
  { emoji: '🍉', label: '西瓜', rare: false },
  { emoji: '🍪', label: '饼干', rare: false },
  { emoji: '🍭', label: '棒棒糖', rare: false },
  { emoji: '🍕', label: '披萨', rare: true },
  { emoji: '🍦', label: '冰淇淋', rare: false },
  { emoji: '🥕', label: '胡萝卜', rare: false },
  { emoji: '🍯', label: '蜂蜜', rare: true },
  { emoji: '🍬', label: '糖果', rare: false },
  { emoji: '🥜', label: '花生', rare: false },
  { emoji: '🍊', label: '橘子', rare: false },
  { emoji: '🍒', label: '樱桃', rare: false },
  { emoji: '🍑', label: '桃子', rare: false },
  { emoji: '🥝', label: '猕猴桃', rare: false },
  { emoji: '🍍', label: '菠萝', rare: false },
  { emoji: '🥥', label: '椰子', rare: false },
  { emoji: '🍩', label: '甜甜圈', rare: false },
  { emoji: '🍿', label: '爆米花', rare: false },
  { emoji: '🥐', label: '牛角包', rare: false },
  { emoji: '🍔', label: '汉堡', rare: true },
  { emoji: '🥞', label: '松饼', rare: true },
  { emoji: '🍫', label: '巧克力', rare: true },
];

export const FOOD_POOL: ReadonlyArray<Food> = FOOD_DEFS.map((f, index) => ({ ...f, index }));

export function foodAt(index: number): Food {
  return FOOD_POOL[index];
}

/**
 * 从食物袋里抽一个（一轮内不重复；抽空后自动补满整池）。
 * 纯函数：不修改传入数组。
 */
export function drawFood(bag: ReadonlyArray<number>, rng: Rng): { food: Food; bag: number[] } {
  const next = bag.length === 0 ? FOOD_POOL.map((f) => f.index) : bag.slice();
  const at = rnd(rng, next.length);
  const index = next[at];
  next.splice(at, 1);
  return { food: foodAt(index), bag: next };
}

/** 图鉴解锁：只增不减 */
export function unlockFood(collection: ReadonlyArray<number>, index: number): { collection: number[]; isNew: boolean } {
  if (collection.includes(index)) return { collection: collection.slice(), isNew: false };
  return { collection: [...collection, index], isNew: true };
}

/**
 * 获得次数归一化：长度对齐食物池，非法/负数/缺省一律按 0。
 * 老存档没有次数键时得到全 0，但不影响已解锁的 collection。
 */
export function normalizeFoodCounts(raw: unknown): number[] {
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  return FOOD_POOL.map((_, index) => {
    const value = Number(list[index]);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  });
}

/** 发放一次食物：按食物 id（index）累计，只增不减 */
export function addFoodCount(counts: ReadonlyArray<number>, index: number): number[] {
  const next = normalizeFoodCounts(counts);
  next[index] = (next[index] ?? 0) + 1;
  return next;
}
