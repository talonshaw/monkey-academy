/**
 * 1080p 逻辑分辨率舞台 + 等比缩放。
 * 舞台内部所有尺寸都是 1920×1080 坐标系下的固定值，
 * 外部只改变 `--stage-scale`，因此任何窗口比例下布局完全一致。
 * 安全边距（--safe-x / --safe-y）在同目录的 stage.css 中定义。
 */
export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 1080;

let currentScale = 1;

export function initStage(): void {
  const apply = () => {
    const scale = Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT);
    currentScale = scale > 0 ? scale : 1;
    document.documentElement.style.setProperty('--stage-scale', currentScale.toFixed(5));
  };

  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  // 兼容 Chromium 66：resize / orientationchange 已覆盖缩放；ResizeObserver（Chrome 64+）
  // 只作补充，老 WebView 缺失时直接跳过，不影响首屏。
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(apply).observe(document.documentElement);
  }
}

export function getScale(): number {
  return currentScale;
}

/** 舞台全局中心（粒子爆发用） */
export function stageCenter(): { x: number; y: number } {
  return { x: DESIGN_WIDTH / 2, y: DESIGN_HEIGHT * 0.46 };
}

/**
 * 视口坐标 → 舞台坐标。
 * 舞台整体被 `transform: scale()` 缩放，因此舞台内的 absolute / fixed 子元素
 * 实际都以 1920×1080 坐标系定位；直接把 getBoundingClientRect() 的结果写回去，
 * 非 1:1 窗口下会偏移。任何「先量位置、再定位」的代码都要走这里换算。
 */
export function toStagePoint(clientX: number, clientY: number): { x: number; y: number } {
  const el = document.getElementById('stage');
  const scale = currentScale || 1;
  if (!el) return { x: clientX, y: clientY };
  const rect = el.getBoundingClientRect();
  return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
}
