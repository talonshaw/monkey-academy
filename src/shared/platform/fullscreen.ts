/** 全屏：桌面端可切换，电视端通常已由系统窗口占满 */
export function isFullscreen(): boolean {
  return !!document.fullscreenElement;
}

export function isFullscreenSupported(): boolean {
  return document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function';
}

export async function toggleFullscreen(): Promise<boolean> {
  if (!isFullscreenSupported()) return false;
  try {
    if (isFullscreen()) {
      await document.exitFullscreen();
      return false;
    }
    await document.documentElement.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}
