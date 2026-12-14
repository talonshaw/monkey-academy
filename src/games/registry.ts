import type { GameDefinition } from '@/shared/shell/types';

/**
 * 游戏注册表：自动收集 games/<id>/index.ts 里导出的 `game`。
 * 新增小游戏只需要新建 games/pinyin/index.ts 并导出 game，公共层无需改动。
 */
const modules = import.meta.glob<{ game: GameDefinition }>('./*/index.ts', { eager: true });

export const GAMES: GameDefinition[] = Object.values(modules)
  .map((mod) => mod.game)
  .filter((game): game is GameDefinition => !!game)
  .sort((a, b) => a.id.localeCompare(b.id));

/** 按 id 选择游戏（?game=xxx 或 #xxx），找不到时回落到第一个 */
export function resolveGame(id?: string | null): GameDefinition {
  const matched = id ? GAMES.find((game) => game.id === id) : undefined;
  if (matched) return matched;
  const fallback = GAMES[0];
  if (!fallback) throw new Error('没有注册任何小游戏（games/*/index.ts）');
  return fallback;
}
