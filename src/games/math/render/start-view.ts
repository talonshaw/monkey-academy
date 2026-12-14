export interface StartCallbacks {
  onPlay: () => void;
  onExit: () => void;
  onOpenCollection: () => void;
}

type StartFocus = 'play' | 'collection';

/** 开场页：遥控器没有 RB，这里放一个可聚焦的图鉴入口 */
export class StartView {
  private readonly overlay: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly collectionBtn: HTMLButtonElement;
  private readonly exitBtn: HTMLButtonElement;
  private focus: StartFocus = 'play';

  constructor(root: HTMLElement, callbacks: StartCallbacks) {
    const overlay = root.querySelector<HTMLElement>('#startOverlay');
    const playBtn = root.querySelector<HTMLButtonElement>('#playBtn');
    const collectionBtn = root.querySelector<HTMLButtonElement>('#startCollectionBtn');
    const exitBtn = root.querySelector<HTMLButtonElement>('#startExitBtn');
    if (!overlay || !playBtn || !collectionBtn || !exitBtn) throw new Error('缺少开场页元素');
    this.overlay = overlay;
    this.playBtn = playBtn;
    this.collectionBtn = collectionBtn;
    this.exitBtn = exitBtn;

    // 点空白处 = 开始游戏；两个按钮各自 stopPropagation
    this.overlay.addEventListener('click', () => callbacks.onPlay());
    this.playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPlay();
    });
    this.collectionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenCollection();
    });
    this.exitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onExit();
    });
    this.renderFocus();
  }

  /** 方向键在「开始 / 图鉴」之间切换 */
  moveFocus(dir: 'up' | 'down' | 'left' | 'right'): void {
    this.focus = dir === 'down' || dir === 'right' ? 'collection' : 'play';
    this.renderFocus();
  }

  /** 遥控器 OK：激活当前聚焦的按钮 */
  activate(): void {
    if (this.focus === 'collection') this.collectionBtn.click();
    else this.playBtn.click();
  }

  private renderFocus(): void {
    this.playBtn.classList.toggle('focused', this.focus === 'play');
    this.collectionBtn.classList.toggle('focused', this.focus === 'collection');
  }

  hide(): void {
    this.overlay.classList.add('hide');
  }

  show(): void {
    this.overlay.classList.remove('hide');
  }

  setExitVisible(visible: boolean): void {
    this.exitBtn.hidden = !visible;
  }

  setExitArmed(armed: boolean): void {
    this.exitBtn.textContent = armed ? '确认退出？' : '退出游戏';
  }
}
