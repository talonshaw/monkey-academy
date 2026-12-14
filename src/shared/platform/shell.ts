/**
 * 运行宿主（壳）探测与退出。
 *
 * 同一份构建产物要跑在四种容器里：
 * - webview2：Windows 桌面壳（WebView2），靠 postMessage 通知宿主关窗
 * - android ：Android TV 壳，由 addJavascriptInterface 注入 AndroidShell
 * - tauri   ：Tauri 2 桌面壳，走 IPC 关闭窗口
 * - browser ：普通浏览器，脚本无法关标签页，只能提示用户
 */
export type ShellKind = 'webview2' | 'android' | 'tauri' | 'browser';

interface WebView2Bridge {
  postMessage(message: string): void;
}

interface AndroidShellBridge {
  /** 由 Kotlin 侧实现：finish() 当前 Activity */
  exit(): void;
}

interface TauriGlobal {
  core?: {
    invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  };
}

declare global {
  interface Window {
    chrome?: { webview?: WebView2Bridge };
    AndroidShell?: AndroidShellBridge;
    __TAURI__?: TauriGlobal;
    /** Android 壳按返回键时调用：返回 true 表示页面已消费，不要关闭 App */
    __tvBack?: () => boolean;
  }
}

export function detectShell(): ShellKind {
  if (window.chrome?.webview) return 'webview2';
  if (window.AndroidShell) return 'android';
  if (window.__TAURI__) return 'tauri';
  return 'browser';
}

/**
 * 是否运行在某个壳里。控件（例如「退出游戏」按钮）只在壳里有意义，
 * 浏览器里点它只会得到一句提示。
 */
export function isEmbedded(): boolean {
  return detectShell() !== 'browser';
}

/** 'shell' 表示已交给宿主处理；'browser' 表示只能提示用户自己关 */
export type ExitResult = 'shell' | 'browser';

export function requestExit(): ExitResult {
  const invoke = window.__TAURI__?.core?.invoke;
  switch (detectShell()) {
    case 'webview2':
      window.chrome?.webview?.postMessage('exit-game');
      return 'shell';
    case 'android':
      window.AndroidShell?.exit();
      return 'shell';
    case 'tauri':
      // 优先关窗口；窗口权限未开时退回 process 退出；都不行才 window.close
      void invoke?.('plugin:window|close', { label: 'main' })
        .catch(() => invoke?.('plugin:process|exit', { code: 0 }))
        .catch(() => window.close());
      return 'shell';
    default:
      window.close();
      return 'browser';
  }
}
