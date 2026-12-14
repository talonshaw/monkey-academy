import { SETTING_ITEMS, type SettingItem } from '../core/settings';
import type { AddLevel, Difficulty, Settings, SubMode } from '../core/types';

export interface SettingsCallbacks {
  onClose: () => void;
  onDifficulty: (difficulty: Difficulty) => void;
  onAddLevel: (level: AddLevel) => void;
  onSubMode: (mode: SubMode) => void;
  onSoundChange: (on: boolean) => void;
  onAutoNextChange: (on: boolean) => void;
  onClearRecords: () => void;
  onExit: () => void;
}

export type ConfirmChoice = 'cancel' | 'ok';

const $ = <T extends HTMLElement>(selector: string, root: ParentNode): T => {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`缺少元素：${selector}`);
  return el;
};

/** 设置页（图鉴已拆成独立页面） */
export class SettingsView {
  private open = false;
  private focus = 0;

  readonly page: HTMLElement;
  private readonly toggleSound: HTMLInputElement;
  private readonly autoNextInput: HTMLInputElement;
  private readonly exitBtn: HTMLButtonElement;
  private readonly setItems: HTMLElement[];
  private readonly diffEl: HTMLElement;
  private readonly addDiffEl: HTMLElement;
  private readonly subDiffEl: HTMLElement;
  private readonly confirmLayer: HTMLElement;
  private readonly confirmCancel: HTMLButtonElement;
  private readonly confirmOk: HTMLButtonElement;
  private confirming = false;
  private confirmChoice: ConfirmChoice = 'cancel';

  constructor(
    root: HTMLElement,
    private readonly callbacks: SettingsCallbacks,
  ) {
    this.page = $('#settingsPage', root);
    this.toggleSound = $<HTMLInputElement>('#toggleSound', root);
    this.autoNextInput = $<HTMLInputElement>('#autoNext', root);
    this.exitBtn = $<HTMLButtonElement>('#exitGameBtn', root);
    this.setItems = [...root.querySelectorAll<HTMLElement>('.set-item')];
    this.diffEl = $('#diff', root);
    this.addDiffEl = $('#addDiff', root);
    this.subDiffEl = $('#subDiff', root);
    this.confirmLayer = $('#clearConfirm', root);
    this.confirmCancel = $<HTMLButtonElement>('#clearCancel', root);
    this.confirmOk = $<HTMLButtonElement>('#clearOk', root);

    this.bind();
  }

  get isOpen(): boolean {
    return this.open;
  }

  get focusIndex(): number {
    return this.focus;
  }

  get settingAtFocus(): SettingItem {
    return SETTING_ITEMS[this.focus];
  }

  private bind(): void {
    $('#closeSettings', this.page).addEventListener('click', () => this.callbacks.onClose());
    this.page.addEventListener('click', (e) => {
      if (e.target === this.page) this.callbacks.onClose();
    });

    this.diffEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-diff]');
      if (btn) this.callbacks.onDifficulty(btn.dataset.diff as Difficulty);
    });
    this.addDiffEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-add]');
      if (btn) this.callbacks.onAddLevel(Number(btn.dataset.add) as AddLevel);
    });
    this.subDiffEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-sub]');
      if (btn) this.callbacks.onSubMode(Number(btn.dataset.sub) as SubMode);
    });
    this.toggleSound.addEventListener('change', () => this.callbacks.onSoundChange(this.toggleSound.checked));
    this.autoNextInput.addEventListener('change', () => this.callbacks.onAutoNextChange(this.autoNextInput.checked));
    this.exitBtn.addEventListener('click', () => this.callbacks.onExit());

    $('#clearRecordsBtn', this.page).addEventListener('click', () => this.openConfirm());
    this.confirmCancel.addEventListener('click', () => this.cancelConfirm());
    this.confirmOk.addEventListener('click', () => this.callbacks.onClearRecords());
  }

  // ==================== 清除记录二次确认 ====================

  get confirmOpen(): boolean {
    return this.confirming;
  }

  get confirmAt(): ConfirmChoice {
    return this.confirmChoice;
  }

  openConfirm(): void {
    this.confirming = true;
    this.confirmChoice = 'cancel'; // 默认停在「取消」，避免误触
    this.confirmLayer.hidden = false;
    this.renderConfirm();
  }

  cancelConfirm(): void {
    this.confirming = false;
    this.confirmLayer.hidden = true;
  }

  /** 方向键在「取消 / 确定清除」之间切换 */
  moveConfirm(choice: ConfirmChoice): void {
    this.confirmChoice = choice;
    this.renderConfirm();
  }

  activateConfirm(): void {
    if (this.confirmChoice === 'ok') this.callbacks.onClearRecords();
    else this.cancelConfirm();
  }

  private renderConfirm(): void {
    this.confirmCancel.classList.toggle('focused', this.confirmChoice === 'cancel');
    this.confirmOk.classList.toggle('focused', this.confirmChoice === 'ok');
  }

  show(): void {
    this.open = true;
    this.cancelConfirm();
    this.page.classList.add('show');
  }

  hide(): void {
    this.open = false;
    this.cancelConfirm();
    this.page.classList.remove('show');
    this.renderFocus();
  }

  setFocus(index: number): void {
    this.focus = index;
    this.renderFocus();
  }

  private renderFocus(): void {
    this.setItems.forEach((el, i) => el.classList.toggle('focused', this.open && i === this.focus));
  }

  /** 把 core 里的设置同步到控件状态 */
  sync(settings: Settings): void {
    this.diffEl.querySelectorAll<HTMLButtonElement>('button[data-diff]').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.diff === settings.difficulty);
    });
    this.addDiffEl.querySelectorAll<HTMLButtonElement>('button[data-add]').forEach((btn) => {
      btn.classList.toggle('on', Number(btn.dataset.add) === settings.addLevel);
    });
    this.subDiffEl.querySelectorAll<HTMLButtonElement>('button[data-sub]').forEach((btn) => {
      btn.classList.toggle('on', Number(btn.dataset.sub) === settings.subMode);
    });
    this.toggleSound.checked = settings.sound;
    this.autoNextInput.checked = settings.autoNext;
  }

  setExitArmed(armed: boolean): void {
    this.exitBtn.textContent = armed ? '确认退出？' : '退出';
  }
}
