import { SLOT_CORE } from './scoring';
import type { Food, MonkeyState, Penalty } from './types';

export interface MeterState {
  slots: number;
  foods: Food[];
}

export interface PenalizeResult extends MeterState {
  penalty: Penalty;
}

/**
 * 扣减顺序（与原版一致）：额外精力（第 3~5 圈）→ 食物 → 核心精力（前 2 圈）。
 * 纯函数：返回新对象，便于单测。
 */
export function penalize(state: MeterState): PenalizeResult {
  if (state.slots > SLOT_CORE) {
    return { slots: state.slots - 1, foods: state.foods.slice(), penalty: 'slot' };
  }
  if (state.foods.length > 0) {
    const foods = state.foods.slice();
    foods.pop();
    return { slots: state.slots, foods, penalty: 'food' };
  }
  if (state.slots > 0) {
    return { slots: state.slots - 1, foods: state.foods.slice(), penalty: 'core' };
  }
  return { slots: state.slots, foods: state.foods.slice(), penalty: 'none' };
}

/** 有食物 → 正常；无食物有圈 → 期待（等着投喂）；都空 → 饿晕 */
export function monkeyStateOf(state: MeterState): MonkeyState {
  if (state.foods.length > 0) return 'normal';
  return state.slots > 0 ? 'expectant' : 'faint';
}

/** 连错挨打会抢走一个食物 */
export function stealFood(foods: ReadonlyArray<Food>): { foods: Food[]; lost: Food | null } {
  if (foods.length === 0) return { foods: [], lost: null };
  const next = foods.slice();
  const lost = next.pop() ?? null;
  return { foods: next, lost };
}
