/** 数字键盘焦点导航：纯函数，键盘 / 手柄 / 遥控器共用同一套几何规则。 */

export const KEYPAD_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['0'],
];

/** 小键盘展开为一维焦点序列（行列几何见 moveFocus）
 *  兼容 Chromium 66：不用 Array.prototype.flat（Chrome 69 起才有），改用 reduce + concat。 */
export const KEYPAD_KEYS: ReadonlyArray<string> = KEYPAD_ROWS.reduce<string[]>(
  (keys, row) => keys.concat(row),
  [],
);

/** 默认停在 5（小键盘中心） */
export const DEFAULT_FOCUS = 4;

export type Direction = 'up' | 'down' | 'left' | 'right';

export function indexOfKey(key: string): number {
  return KEYPAD_KEYS.indexOf(key);
}

/** 0 独占最后一行，左右移动不改变焦点 */
export function moveFocus(index: number, dir: Direction): number {
  const total = KEYPAD_KEYS.length;
  const idx = ((index % total) + total) % total;
  let row: number;
  let col: number;
  if (idx <= 2) {
    row = 0;
    col = idx;
  } else if (idx <= 5) {
    row = 1;
    col = idx - 3;
  } else if (idx <= 8) {
    row = 2;
    col = idx - 6;
  } else {
    row = 3;
    col = 1;
  }

  if (dir === 'left' || dir === 'right') {
    if (row === 3) return idx;
    col = (col + (dir === 'left' ? 2 : 1)) % 3;
    return row * 3 + col;
  }
  if (dir === 'up') {
    if (row === 0) return 9;
    if (row === 3) return 7;
    return (row - 1) * 3 + col;
  }
  if (row === 3) return 1;
  if (row === 2) return 9;
  return (row + 1) * 3 + col;
}
