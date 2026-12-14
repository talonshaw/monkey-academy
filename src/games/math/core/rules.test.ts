import { describe, expect, it } from 'vitest';
import { addFoodCount, drawFood, FOOD_POOL, foodAt, normalizeFoodCounts, unlockFood } from './foods';
import { DEFAULT_FOCUS, KEYPAD_KEYS, moveFocus } from './keypad';
import { monkeyStateOf, penalize, stealFood } from './meter';
import { generateQuestion } from './question';
import { seededRng } from '@/shared/core/rng';
import { comboGain, comboMilestone, comboTier, SLOT_MAX } from './scoring';
import { DEFAULT_SETTINGS, cycleSubMode, moveMenuFocus, nextDifficulty, sanitizeSettings, SETTING_ITEMS, timeLimitOf, toggleAddLevel } from './settings';
import type { Food, Settings } from './types';

const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

describe('出题规则', () => {
  it('加法入门：两项都在 0~10 且至少一项不超过 5', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion(settings({ addLevel: 1, subMode: 0 }), rng);
      expect(q.op).toBe('+');
      expect(q.a).toBeGreaterThanOrEqual(0);
      expect(q.a).toBeLessThanOrEqual(10);
      expect(q.b).toBeGreaterThanOrEqual(0);
      expect(q.b).toBeLessThanOrEqual(10);
      expect(Math.min(q.a, q.b)).toBeLessThanOrEqual(5);
      expect(q.answer).toBe(q.a + q.b);
    }
  });

  it('加法进阶：两项都是 0~10', () => {
    const rng = seededRng(11);
    let sawBig = false;
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion(settings({ addLevel: 2, subMode: 0 }), rng);
      expect(q.answer).toBe(q.a + q.b);
      if (q.a > 5 && q.b > 5) sawBig = true;
    }
    expect(sawBig).toBe(true);
  });

  it('减法入门：减数不超过 5 且不超过被减数，结果不为负', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion(settings({ subMode: 1 }), rng);
      if (q.op !== '−') continue;
      expect(q.b).toBeLessThanOrEqual(Math.min(5, q.a));
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBe(q.a - q.b);
    }
  });

  it('减法进阶：减数不超过被减数', () => {
    const rng = seededRng(5);
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion(settings({ subMode: 2 }), rng);
      if (q.op !== '−') continue;
      expect(q.b).toBeLessThanOrEqual(q.a);
      expect(q.answer).toBe(q.a - q.b);
    }
  });

  it('关闭减法后只出加法', () => {
    const rng = seededRng(9);
    for (let i = 0; i < 300; i++) {
      expect(generateQuestion(settings({ subMode: 0 }), rng).op).toBe('+');
    }
  });

  it('不会连续出完全相同的题', () => {
    const rng = seededRng(21);
    let last = '';
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion(settings({ addLevel: 1 }), rng, last);
      expect(q.key).not.toBe(last);
      last = q.key;
    }
  });
});

describe('计分规则', () => {
  it('基础分 10，连击每级 +2，最多 +28', () => {
    expect(comboGain(1)).toBe(10);
    expect(comboGain(2)).toBe(12);
    expect(comboGain(5)).toBe(18);
    expect(comboGain(10)).toBe(28);
    expect(comboGain(30)).toBe(28);
  });

  it('连击里程碑 3 / 5 / 每满 10', () => {
    expect(comboMilestone(2)).toBe(0);
    expect(comboMilestone(3)).toBe(10);
    expect(comboMilestone(5)).toBe(20);
    expect(comboMilestone(9)).toBe(0);
    expect(comboMilestone(10)).toBe(50);
    expect(comboMilestone(20)).toBe(50);
  });

  it('连击徽章分级', () => {
    expect(comboTier(0)).toBe(0);
    expect(comboTier(2)).toBe(0);
    expect(comboTier(3)).toBe(1);
    expect(comboTier(5)).toBe(2);
    expect(comboTier(10)).toBe(3);
  });
});

describe('精力圈与猴子状态', () => {
  const food: Food = foodAt(0);

  it('先扣额外精力，再扣食物，最后扣核心精力', () => {
    expect(penalize({ slots: 4, foods: [] })).toMatchObject({ slots: 3, penalty: 'slot' });
    expect(penalize({ slots: 2, foods: [food] })).toMatchObject({ slots: 2, foods: [], penalty: 'food' });
    expect(penalize({ slots: 2, foods: [] })).toMatchObject({ slots: 1, penalty: 'core' });
    expect(penalize({ slots: 1, foods: [] })).toMatchObject({ slots: 0, penalty: 'core' });
    expect(penalize({ slots: 0, foods: [] })).toMatchObject({ slots: 0, penalty: 'none' });
  });

  it('有食物正常 / 有圈期待 / 都没有饿晕', () => {
    expect(monkeyStateOf({ slots: 0, foods: [food] })).toBe('normal');
    expect(monkeyStateOf({ slots: 2, foods: [] })).toBe('expectant');
    expect(monkeyStateOf({ slots: 0, foods: [] })).toBe('faint');
  });

  it('获得次数：缺省/脏数据按 0，按食物 id 只增不减', () => {
    const zero = normalizeFoodCounts(undefined);
    expect(zero).toHaveLength(FOOD_POOL.length);
    expect(zero.every((n) => n === 0)).toBe(true);
    expect(normalizeFoodCounts([3, -1, 'x', 2.9])).toMatchObject({ 0: 3, 1: 0, 2: 0, 3: 2 });
    expect(normalizeFoodCounts([1, 2, 3])).toHaveLength(FOOD_POOL.length);

    const once = addFoodCount([], 4);
    expect(once[4]).toBe(1);
    const twice = addFoodCount(once, 4);
    expect(twice[4]).toBe(2);
    expect(once[4]).toBe(1); // 不修改传入数组
  });

  it('挨打会抢走一个食物', () => {
    expect(stealFood([food])).toMatchObject({ foods: [], lost: food });
    expect(stealFood([])).toMatchObject({ foods: [], lost: null });
  });
});

describe('数字键盘导航', () => {
  it('默认焦点是 5', () => {
    expect(KEYPAD_KEYS[DEFAULT_FOCUS]).toBe('5');
  });

  it('中间行的左右移动', () => {
    expect(moveFocus(4, 'left')).toBe(3);
    expect(moveFocus(4, 'right')).toBe(5);
    expect(moveFocus(3, 'left')).toBe(5);
  });

  it('上下移动与 0 键的特殊规则', () => {
    expect(moveFocus(4, 'up')).toBe(1);
    expect(moveFocus(4, 'down')).toBe(7);
    expect(moveFocus(1, 'up')).toBe(9);
    expect(moveFocus(7, 'down')).toBe(9);
    expect(moveFocus(9, 'up')).toBe(7);
    expect(moveFocus(9, 'down')).toBe(1);
  });

  it('0 独占一行，左右不移动', () => {
    expect(moveFocus(9, 'left')).toBe(9);
    expect(moveFocus(9, 'right')).toBe(9);
  });
});

describe('食物与图鉴', () => {
  it('一轮内不重复，抽完自动补满', () => {
    const rng = seededRng(2);
    let bag: number[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < FOOD_POOL.length; i++) {
      const drawn = drawFood(bag, rng);
      bag = drawn.bag;
      expect(seen.has(drawn.food.index)).toBe(false);
      seen.add(drawn.food.index);
    }
    expect(bag).toHaveLength(0);
    expect(seen.size).toBe(FOOD_POOL.length);
    expect(drawFood(bag, rng).bag).toHaveLength(FOOD_POOL.length - 1);
  });

  it('图鉴只增不减', () => {
    expect(unlockFood([], 2)).toMatchObject({ isNew: true, collection: [2] });
    expect(unlockFood([2], 2)).toMatchObject({ isNew: false, collection: [2] });
  });

  it('稀有食物带 rare 标记', () => {
    expect(FOOD_POOL.filter((f) => f.rare).length).toBeGreaterThan(0);
  });
});

describe('设置菜单规则', () => {
  it('难度按 简单/普通/困难 循环', () => {
    expect(nextDifficulty('normal', 1)).toBe('hard');
    expect(nextDifficulty('hard', 1)).toBe('easy');
    expect(nextDifficulty('easy', -1)).toBe('hard');
  });

  it('减法三档循环', () => {
    expect(cycleSubMode(0, 1)).toBe(1);
    expect(cycleSubMode(2, 1)).toBe(0);
    expect(cycleSubMode(0, -1)).toBe(2);
  });

  it('加法难度切换', () => {
    expect(toggleAddLevel(1)).toBe(2);
    expect(toggleAddLevel(2)).toBe(1);
  });

  it('设置项焦点循环', () => {
    const last = SETTING_ITEMS.length - 1;
    expect(moveMenuFocus(0, -1)).toBe(last);
    expect(moveMenuFocus(last, 1)).toBe(0);
    expect(SETTING_ITEMS).toContain('clearRecords'); // 清除记录在菜单里
  });
});

describe('设置存档校验（读盘白名单）', () => {
  it('空存档 / 非对象 / 坏 JSON 值一律退回默认设置', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('oops')).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({})).toEqual(DEFAULT_SETTINGS);
  });

  it('合法字段原样保留', () => {
    const raw = { difficulty: 'hard', addLevel: 2, subMode: 2, sound: false, autoNext: false } as const;
    expect(sanitizeSettings(raw)).toEqual({ ...raw });
  });

  it('越界或类型错误的字段逐个回退，不连带其它字段', () => {
    expect(
      sanitizeSettings({ difficulty: 'nightmare', addLevel: 2, subMode: 3, sound: 'no', autoNext: true }),
    ).toEqual({ difficulty: 'normal', addLevel: 2, subMode: 0, sound: true, autoNext: true });
    expect(sanitizeSettings({ addLevel: 0 }).addLevel).toBe(1);
    expect(sanitizeSettings({ subMode: -1 }).subMode).toBe(0);
  });

  it('难度换算的倒计时秒数与档位一致', () => {
    expect(timeLimitOf(sanitizeSettings({ difficulty: 'easy' }))).toBe(90);
    expect(timeLimitOf(sanitizeSettings({ difficulty: 'hard' }))).toBe(30);
  });
});

describe('常量一致性', () => {
  it('精力圈上限为 5', () => {
    expect(SLOT_MAX).toBe(5);
  });
});
