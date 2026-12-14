import { describe, expect, it } from 'vitest';
import { GAMEPAD_BUTTON_ACTIONS } from './gamepad';
import { mapKey } from './keymap';

/** 只造 mapKey 真正用到的字段 */
const key = (init: Partial<KeyboardEvent> & { key: string }): KeyboardEvent =>
  ({ code: '', keyCode: 0, shiftKey: false, ...init }) as KeyboardEvent;

describe('动作映射：图鉴入口', () => {
  it('键盘 G 打开图鉴（桌面 / 电视一致）', () => {
    expect(mapKey(key({ key: 'g', code: 'KeyG' }), 'desktop')).toMatchObject({ action: 'openCollection' });
    expect(mapKey(key({ key: 'G', code: 'KeyG' }), 'tv')).toMatchObject({ action: 'openCollection' });
  });

  it('手柄 RB 通过动作表映射到 openCollection，而非硬编码按键', () => {
    expect(GAMEPAD_BUTTON_ACTIONS[5]).toBe('openCollection'); // RB
    expect(GAMEPAD_BUTTON_ACTIONS[0]).toBe('confirm'); // A
    expect(GAMEPAD_BUTTON_ACTIONS[1]).toBe('submit'); // B
    expect(GAMEPAD_BUTTON_ACTIONS[8]).toBe('openSettings'); // Select
  });
});

describe('动作映射：未受影响的部分', () => {
  it('电视遥控器返回键改为退格，长按打开设置（遥控器没有退格键）', () => {
    expect(mapKey(key({ key: 'Escape' }), 'tv')).toMatchObject({ action: 'delete', hold: 'openSettings' });
    expect(mapKey(key({ key: 'Unidentified', keyCode: 10009 }), 'tv')).toMatchObject({
      action: 'delete',
      hold: 'openSettings',
    });
    expect(mapKey(key({ key: 'Escape' }), 'desktop')).toMatchObject({ action: 'back' });
  });

  it('e.key 为 Unidentified 时靠 keyCode 兜底方向键与 OK', () => {
    const tv = (keyCode: number) => mapKey(key({ key: 'Unidentified', keyCode }), 'tv');
    expect(tv(19)).toMatchObject({ action: 'nav.up' });
    expect(tv(20)).toMatchObject({ action: 'nav.down' });
    expect(tv(21)).toMatchObject({ action: 'nav.left' });
    expect(tv(22)).toMatchObject({ action: 'nav.right' });
    expect(tv(23)).toMatchObject({ action: 'confirm', hold: 'submit' });
    expect(tv(4)).toMatchObject({ action: 'delete', hold: 'openSettings' });
    expect(mapKey(key({ key: 'Unidentified', keyCode: 66 }), 'desktop')).toMatchObject({ action: 'submit' });
    // 未映射的键码不应误报
    expect(tv(999)).toBeNull();
  });

  it('数字键与提交键保持原样', () => {
    expect(mapKey(key({ key: '7', code: 'Digit7' }), 'desktop')).toMatchObject({ action: 'digit', digit: '7' });
    expect(mapKey(key({ key: 'Enter', code: 'Enter' }), 'desktop')).toMatchObject({ action: 'submit' });
    expect(mapKey(key({ key: 'Enter', code: 'Enter' }), 'tv')).toMatchObject({ action: 'confirm', hold: 'submit' });
  });
});
