/**
 * 对局循环：统一 requestAnimationFrame 驱动，时间由外部传入，
 * 游戏只实现「每帧推进 + 渲染」这一件事。
 */
export interface LoopHandle {
  stop: () => void;
}

export function startGameLoop(step: (now: number) => void): LoopHandle {
  let running = true;
  let frameId = 0;

  const frame = (timestamp: number) => {
    if (!running) return;
    step(timestamp);
    frameId = requestAnimationFrame(frame);
  };

  frameId = requestAnimationFrame(frame);

  return {
    stop: () => {
      running = false;
      cancelAnimationFrame(frameId);
    },
  };
}
