import type { Food, MonkeyState, Penalty, Question, Settings } from './types';
import type { SfxName } from '@/shared/core/sfx';

/**
 * core → 表现层的单向事件流。
 * core 只描述「发生了什么」，render 决定「长什么样」，platform 决定「发什么声音」。
 */
export type GameEvent =
  | { type: 'game:start' }
  | { type: 'game:reset' }
  | { type: 'round:start'; question: Question }
  | { type: 'input'; value: string; digit?: string }
  | { type: 'answer:correct'; gain: number; bonus: number; milestone: number }
  | { type: 'answer:wrong'; penalty: Penalty; faint: boolean }
  | { type: 'answer:timeout'; penalty: Penalty; faint: boolean }
  | { type: 'score'; score: number; best: number }
  | { type: 'combo'; combo: number; tier: 0 | 1 | 2 | 3 }
  | { type: 'slots'; slots: number }
  | { type: 'foods'; foods: Food[] }
  | { type: 'monkey'; state: MonkeyState }
  | { type: 'smack'; wrongStreak: number; lost: Food | null }
  | { type: 'reward'; food: Food; isNew: boolean; rare: boolean; sub: string }
  | { type: 'reward:end' }
  | { type: 'collection'; collection: number[]; counts: number[] }
  | { type: 'settings'; settings: Settings }
  | { type: 'focus'; index: number }
  | { type: 'lock'; locked: boolean }
  | { type: 'flash'; kind: 'ok' | 'bad' }
  | { type: 'shake' }
  | { type: 'burst' }
  | { type: 'celebrate'; kind: 'record' | 'combo' }
  | { type: 'floatScore'; text: string }
  | { type: 'sound'; name: SfxName }
  | { type: 'toast'; text: string; ms: number }
  | { type: 'settings:open' }
  | { type: 'settings:close' }
  | { type: 'collection:open' }
  | { type: 'collection:close' };
