import { describe, expect, it } from 'vitest';
import { GAMES, resolveGame } from './registry';

describe('游戏注册表', () => {
  it('自动收集 games/*/index.ts 里的定义', () => {
    expect(GAMES.length).toBeGreaterThan(0);
    expect(GAMES.every((game) => !!game.id && typeof game.mount === 'function')).toBe(true);
  });

  it('id 唯一', () => {
    const ids = GAMES.map((game) => game.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('按 id 选择，未知 id 回落到第一个', () => {
    expect(resolveGame('math').id).toBe('math');
    expect(resolveGame('pinyin').id).toBe(GAMES[0].id);
    expect(resolveGame(null).id).toBe(GAMES[0].id);
  });

  it('数学玩法的存档前缀沿用旧键名', () => {
    expect(resolveGame('math').storagePrefix).toBe('math');
  });
});
