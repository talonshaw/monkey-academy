import type { GameAction } from './actions';
import { HOLD_MS, mapKey, type InputProfile } from './keymap';

/**
 * 键盘 / 电视遥控器输入。
 * 遥控器在浏览器里同样以 keydown 形式到达，差异只在 keymap 配置。
 */
export function createKeyboardInput(profile: InputProfile, emit: (action: GameAction) => void): () => void {
  const holdTimers = new Map<string, number>();

  const clearHold = (id: string) => {
    const timer = holdTimers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      holdTimers.delete(id);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const mapping = mapKey(e, profile);
    if (!mapping) return;
    // 只要命中映射就吃掉默认行为：方向键滚动、空格翻页、Tab 切焦点、
    // 以及电视上用 keyCode 兜底时 e.key 为 'Unidentified' 的情况
    e.preventDefault();

    const id = e.code || e.key;
    if (e.repeat) {
      if (mapping.action.startsWith('nav.')) emit({ name: mapping.action, repeat: true });
      return;
    }

    emit({ name: mapping.action, digit: mapping.digit });

    if (mapping.hold) {
      clearHold(id);
      const hold = mapping.hold;
      holdTimers.set(
        id,
        window.setTimeout(() => {
          holdTimers.delete(id);
          emit({ name: hold, hold: true });
        }, HOLD_MS),
      );
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    clearHold(e.code || e.key);
  };

  const onBlur = () => {
    holdTimers.forEach((timer) => window.clearTimeout(timer));
    holdTimers.clear();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    onBlur();
  };
}
