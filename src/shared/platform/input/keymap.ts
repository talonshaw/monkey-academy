import type { ActionName, GameAction } from './actions';

export type InputProfile = 'desktop' | 'tv';

/**
 * Android TV / Google TV 遥控器只保证方向键 + OK + 返回，
 * 因此电视配置用「长按 OK = 提交、长按返回 = 设置」补齐手柄的 B / Select。
 */
export function detectProfile(): InputProfile {
  const ua = navigator.userAgent;
  if (/Android TV|GoogleTV|Google TV|SmartTV|SMART-TV|Tizen|Web0S|webOS|AFT[A-Z]|BRAVIA/i.test(ua)) {
    return 'tv';
  }
  // 小米/红米电视的 UA 只写 Android + wv)（WebView），不带 Android TV 字样。
  // 电视不是手机，UA 里没有 Mobile，据此兜底识别。
  if (/Android/i.test(ua) && /wv\)/.test(ua) && !/Mobile/i.test(ua)) {
    return 'tv';
  }
  return 'desktop';
}

/** URL 显式指定（?profile=tv），壳可以在启动时强制，避免依赖 UA 猜测 */
export function profileFromParam(value: string | null): InputProfile | null {
  return value === 'tv' || value === 'desktop' ? value : null;
}

/**
 * 部分电视 WebView（尤其 Android 9 以前的三方内核）对遥控器按键只给 keyCode，
 * e.key 是 'Unidentified'。这里按 Android KeyEvent 码补一层兜底。
 */
const DPAD_KEY_CODES: Record<number, ActionName> = {
  19: 'nav.up',
  20: 'nav.down',
  21: 'nav.left',
  22: 'nav.right',
};

/** 23 = KEYCODE_DPAD_CENTER，66 = KEYCODE_ENTER */
const OK_KEY_CODES = new Set([23, 66]);

const BACK_KEY_CODES = new Set([4, 8, 461, 10009]);
const MENU_KEY_CODES = new Set([82, 93]);

/** 长按阈值：超过后触发 hold 动作（电视遥控器用 OK 长按提交） */
export const HOLD_MS = 450;

export interface KeyMapping {
  action: ActionName;
  digit?: string;
  hold?: ActionName;
}

export function mapKey(e: KeyboardEvent, profile: InputProfile): KeyMapping | null {
  const digitCode = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
  if (digitCode) return { action: 'digit', digit: digitCode[1] };
  if (/^[0-9]$/.test(e.key)) return { action: 'digit', digit: e.key };

  switch (e.key) {
    case 'ArrowUp':
      return { action: 'nav.up' };
    case 'ArrowDown':
      return { action: 'nav.down' };
    case 'ArrowLeft':
      return { action: 'nav.left' };
    case 'ArrowRight':
      return { action: 'nav.right' };
    case 'Enter':
    case 'NumpadEnter':
      return profile === 'tv' ? { action: 'confirm', hold: 'submit' } : { action: 'submit' };
    case ' ':
      return { action: 'confirm', hold: 'submit' };
    case 'Backspace':
      return { action: 'delete' };
    case 'Escape':
      // 电视遥控器只有返回键，没有退格键：短按退格、长按打开设置，
      // 否则输错一位数字就只能提交认罚
      return profile === 'tv' ? { action: 'delete', hold: 'openSettings' } : { action: 'back' };
    case 'Tab':
      return { action: e.shiftKey ? 'tab.prev' : 'tab.next' };
    case 'MediaPlayPause':
    case 'MediaTrackNext':
      return { action: 'submit' };
    case 'ContextMenu':
      return { action: 'openSettings' };
    case 's':
    case 'S':
      return { action: 'toggleSubtraction' };
    case 'g':
    case 'G':
      return { action: 'openCollection' };
    case 'm':
    case 'M':
      return { action: 'toggleSound' };
    case 'f':
    case 'F':
    case 'F11':
      return { action: 'fullscreen' };
    default:
      break;
  }

  const dpad = DPAD_KEY_CODES[e.keyCode];
  if (dpad) return { action: dpad };

  if (OK_KEY_CODES.has(e.keyCode)) {
    return profile === 'tv' ? { action: 'confirm', hold: 'submit' } : { action: 'submit' };
  }

  if (BACK_KEY_CODES.has(e.keyCode)) {
    return profile === 'tv'
      ? { action: 'delete', hold: 'openSettings' }
      : { action: 'back' };
  }
  if (MENU_KEY_CODES.has(e.keyCode)) return { action: 'openSettings' };
  return null;
}

export function toAction(mapping: KeyMapping, repeat = false): GameAction {
  return { name: mapping.action, digit: mapping.digit, repeat };
}
