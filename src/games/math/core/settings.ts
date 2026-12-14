import type { AddLevel, Difficulty, Settings, SubMode } from './types';

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'normal',
  addLevel: 1,
  subMode: 0,
  sound: true,
  autoNext: true,
};

/** 难度对应倒计时秒数 */
export const DIFFICULTY_SECONDS: Record<Difficulty, number> = { easy: 90, normal: 60, hard: 30 };

export const DIFFICULTY_ORDER: ReadonlyArray<Difficulty> = ['easy', 'normal', 'hard'];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: '简单 90s',
  normal: '普通 60s',
  hard: '困难 30s',
};

/** 设置页条目顺序，与方向键上下移动一致 */
export type SettingItem =
  | 'difficulty'
  | 'addLevel'
  | 'subMode'
  | 'sound'
  | 'autoNext'
  | 'clearRecords'
  | 'exit';

export const SETTING_ITEMS: ReadonlyArray<SettingItem> = [
  'difficulty',
  'addLevel',
  'subMode',
  'sound',
  'autoNext',
  'clearRecords',
  'exit',
];

export function moveMenuFocus(index: number, dir: number, total = SETTING_ITEMS.length): number {
  return (index + dir + total) % total;
}

export function nextDifficulty(current: Difficulty, dir: number): Difficulty {
  const at = DIFFICULTY_ORDER.indexOf(current);
  return DIFFICULTY_ORDER[(at + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
}

export function toggleAddLevel(level: AddLevel): AddLevel {
  return level === 1 ? 2 : 1;
}

export function cycleSubMode(mode: SubMode, dir: number): SubMode {
  return (((mode + dir) % 3) + 3) % 3 as SubMode;
}

export function timeLimitOf(settings: Settings): number {
  return DIFFICULTY_SECONDS[settings.difficulty];
}

/**
 * 存档读回的白名单校验：任何字段类型不对 / 取值越界，都退回默认值。
 * 存档可能来自旧版本或被手工改坏，不能让脏值直接进入会话状态。
 */
export function sanitizeSettings(raw: unknown): Settings {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const difficulty = DIFFICULTY_ORDER.includes(source.difficulty as Difficulty)
    ? (source.difficulty as Difficulty)
    : DEFAULT_SETTINGS.difficulty;

  return {
    difficulty,
    addLevel: source.addLevel === 2 ? 2 : 1,
    subMode: source.subMode === 1 || source.subMode === 2 ? source.subMode : 0,
    sound: typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound,
    autoNext: typeof source.autoNext === 'boolean' ? source.autoNext : DEFAULT_SETTINGS.autoNext,
  };
}
