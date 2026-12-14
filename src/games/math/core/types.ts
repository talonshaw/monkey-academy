/** 全局领域类型：core 层不依赖 DOM / 浏览器 API。 */

export type Operation = '+' | '−';

/** 答题时限档位 */
export type Difficulty = 'easy' | 'normal' | 'hard';

/** 减法档位：0 关 / 1 入门 / 2 进阶 */
export type SubMode = 0 | 1 | 2;

/** 加法档位：1 入门 / 2 进阶 */
export type AddLevel = 1 | 2;

/** 猴子状态：有食物 / 有圈无食物（等投喂）/ 饿晕 */
export type MonkeyState = 'normal' | 'expectant' | 'faint';

export interface Settings {
  difficulty: Difficulty;
  addLevel: AddLevel;
  subMode: SubMode;
  sound: boolean;
  autoNext: boolean;
}

export interface Question {
  a: number;
  b: number;
  op: Operation;
  answer: number;
  /** 去重用的题目标识 */
  key: string;
}

export interface Food {
  /** 在 FOOD_POOL 中的下标，图鉴与食物袋都用它做标识 */
  index: number;
  emoji: string;
  label: string;
  rare: boolean;
}

/** 答错 / 超时的扣减结果 */
export type Penalty = 'slot' | 'food' | 'core' | 'none';

