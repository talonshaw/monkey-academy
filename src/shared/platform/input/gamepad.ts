import type { ActionName, GameAction } from './actions';

/** Xbox 标准布局（Chrome / WebView2 / Android TV 一致） */
export const GAMEPAD_BUTTON_ACTIONS: Record<number, ActionName> = {
  0: 'confirm', // A
  1: 'submit', // B
  2: 'delete', // X
  3: 'openSettings', // Y
  4: 'tab.prev', // LB
  5: 'openCollection', // RB
  6: 'tab.prev', // LT
  7: 'tab.next', // RT
  8: 'openSettings', // Select / View
  9: 'restart', // Start / Menu
};

const DPAD: Record<number, ActionName> = {
  12: 'nav.up',
  13: 'nav.down',
  14: 'nav.left',
  15: 'nav.right',
};

/** 长按方向键：先立即移动，380ms 后开始每 120ms 连发（与原版一致） */
const REPEAT_DELAY = 380;
const REPEAT_INTERVAL = 120;
const AXIS_DEADZONE = 0.5;

export interface GamepadInputOptions {
  emit: (action: GameAction) => void;
  onConnected?: () => void;
}

export function createGamepadInput({ emit, onConnected }: GamepadInputOptions): () => void {
  const prevButtons: Record<string, boolean> = {};
  const nextRepeat: Record<string, number> = {};
  let rafId = 0;
  let running = true;
  /** 固定跟随一个手柄，拔掉后自动切到下一个可用的，避免多手柄互相打架 */
  let activeIndex: number | null = null;

  const resetState = () => {
    for (const key of Object.keys(prevButtons)) prevButtons[key] = false;
    for (const key of Object.keys(nextRepeat)) nextRepeat[key] = 0;
    activeIndex = null;
  };

  const stopLoop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  /** 有手柄才跑 rAF；没有手柄时不轮询，避免电视上空转占 CPU */
  const hasConnectedPad = (): boolean => {
    if (typeof navigator.getGamepads !== 'function') return false;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected) return true;
    }
    return false;
  };

  const schedule = () => {
    if (!running || rafId) return;
    rafId = requestAnimationFrame(step);
  };

  const onConnectedEvent = () => {
    onConnected?.();
    schedule();
  };
  const onDisconnectedEvent = () => {
    resetState();
    if (hasConnectedPad()) schedule();
    else stopLoop();
  };
  window.addEventListener('gamepadconnected', onConnectedEvent);
  window.addEventListener('gamepaddisconnected', onDisconnectedEvent);

  const pickPad = (): Gamepad | null => {
    const pads = navigator.getGamepads?.() ?? [];
    if (activeIndex !== null) {
      const current = pads[activeIndex];
      if (current?.connected) return current;
      // 正在用的手柄拔了：清掉按键状态，重新挑一个
      resetState();
    }
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad?.connected) {
        activeIndex = i;
        return pad;
      }
    }
    return null;
  };

  const step = () => {
    rafId = 0;
    if (!running) return;
    const pad = pickPad();
    if (!pad) return; // 没手柄就停表，等 gamepadconnected 再启动
    {
      const now = performance.now();
      const axes = pad.axes ?? [0, 0, 0, 0];
      const ax = Math.abs(axes[0]) > AXIS_DEADZONE ? Math.sign(axes[0]) : 0;
      const ay = Math.abs(axes[1]) > AXIS_DEADZONE ? Math.sign(axes[1]) : 0;
      const dirs: Record<string, boolean> = {
        'nav.up': !!pad.buttons[12]?.pressed || ay < 0,
        'nav.down': !!pad.buttons[13]?.pressed || ay > 0,
        'nav.left': !!pad.buttons[14]?.pressed || ax < 0,
        'nav.right': !!pad.buttons[15]?.pressed || ax > 0,
      };

      for (const name of Object.keys(dirs)) {
        if (dirs[name]) {
          if (!prevButtons[name]) {
            emit({ name: name as ActionName });
            nextRepeat[name] = now + REPEAT_DELAY;
          } else if (now >= nextRepeat[name]) {
            emit({ name: name as ActionName, repeat: true });
            nextRepeat[name] = now + REPEAT_INTERVAL;
          }
        } else {
          nextRepeat[name] = 0;
        }
        prevButtons[name] = dirs[name];
      }

      pad.buttons.forEach((button, index) => {
        const id = `b${index}`;
        const action = GAMEPAD_BUTTON_ACTIONS[index] ?? DPAD[index];
        if (button.pressed && !prevButtons[id] && action && !DPAD[index]) {
          emit({ name: action });
        }
        prevButtons[id] = button.pressed;
      });
    }
    schedule();
  };

  if (hasConnectedPad()) schedule();

  return () => {
    running = false;
    stopLoop();
    window.removeEventListener('gamepadconnected', onConnectedEvent);
    window.removeEventListener('gamepaddisconnected', onDisconnectedEvent);
  };
}
