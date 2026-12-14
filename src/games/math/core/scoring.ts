/**
 * 数学玩法的计分与奖励规则：与玩法数值一一对应，改动集中在这里。
 * 通用的「加分 / 最高分 / 新纪录」逻辑在 shared/core/scoring.ts。
 */

export const BASE_GAIN = 10;
/** 连击加成封顶后每级 +2，最多算到第 10 连击 */
export const COMBO_STEP = 2;
export const COMBO_STEP_CAP = 9;
export const RARE_BONUS = 30;

/** 答对基础分：10 + (连击-1)*2，最多 +28 */
export function comboGain(combo: number): number {
  return BASE_GAIN + Math.min(combo - 1, COMBO_STEP_CAP) * COMBO_STEP;
}

/** 连击里程碑奖励：3 / 5 / 每满 10 次 */
export function comboMilestone(combo: number): number {
  if (combo === 3) return 10;
  if (combo === 5) return 20;
  if (combo >= 10 && combo % 10 === 0) return 50;
  return 0;
}

/** 连击徽章分级：0 无 / 1 铜 3+ / 2 银 5+ / 3 金 10+ */
export function comboTier(combo: number): 0 | 1 | 2 | 3 {
  if (combo >= 10) return 3;
  if (combo >= 5) return 2;
  if (combo >= 3) return 1;
  return 0;
}

/** 精力圈：初始填充 2 个，最多 5 个，前 2 个为核心精力 */
export const SLOT_MAX = 5;
export const SLOT_INITIAL = 2;
export const SLOT_CORE = 2;
