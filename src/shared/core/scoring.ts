/**
 * 跨游戏复用的计分框架：积分累加 + 最高分判定 + 新纪录只庆祝一次。
 * 具体加分规则（连击、稀有奖励等）留在各游戏的 core 里。
 */
export interface ScoreResult {
  score: number;
  best: number;
  /** 本局首次刷新已有最高分 */
  newRecord: boolean;
}

export function addScore(
  score: number,
  best: number,
  delta: number,
  recordCelebrated: boolean,
): ScoreResult {
  const prevBest = best;
  const nextScore = score + delta;
  const nextBest = Math.max(prevBest, nextScore);
  const newRecord = !recordCelebrated && prevBest > 0 && nextScore > prevBest;
  return { score: nextScore, best: nextBest, newRecord };
}
