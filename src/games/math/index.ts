import './styles/game.css';
import type { GameDefinition } from '@/shared/shell/types';
import { mountMathGame } from './controller';

/**
 * 数学玩法（10 以内加减法）。
 * storagePrefix 保持 'math'，老版本的 mathBest / mathCollection 存档可直接续用。
 */
export const game: GameDefinition = {
  id: 'math',
  name: '算一算',
  storagePrefix: 'math',
  mount: mountMathGame,
};
