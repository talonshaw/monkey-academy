/**
 * 统一动作名：键盘、Xbox 手柄、电视遥控器都映射到这里，
 * 业务层只认动作，不关心物理按键。
 */
export type ActionName =
  | 'nav.up'
  | 'nav.down'
  | 'nav.left'
  | 'nav.right'
  | 'confirm'
  | 'submit'
  | 'delete'
  | 'back'
  | 'restart'
  | 'openSettings'
  | 'openCollection'
  | 'digit'
  | 'tab.prev'
  | 'tab.next'
  | 'toggleSubtraction'
  | 'toggleSound'
  | 'fullscreen';

export interface GameAction {
  name: ActionName;
  /** digit 动作携带 0-9 */
  digit?: string;
  /** 长按自动重复产生的动作 */
  repeat?: boolean;
  /** 长按到点补发的动作（例如电视遥控器长按 OK = 提交） */
  hold?: boolean;
}
