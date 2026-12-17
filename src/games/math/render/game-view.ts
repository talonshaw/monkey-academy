import type { GameEvent } from '../core/events';
import type { Food, MonkeyState, Question } from '../core/types';
import type { SfxName } from '@/shared/core/sfx';
import type { InputProfile } from '@/shared/platform/input';
import { Effects, fxMarkup } from '@/shared/ui/effects';
import { sceneMarkup } from '@/shared/ui/scene';
import { CollectionView } from './collection-view';
import { RewardView } from './reward-view';
import { SettingsView, type SettingsCallbacks } from './settings-view';
import { StartView } from './start-view';
import {
  buildKeypad,
  collectionMarkup,
  gameMarkup,
  rewardMarkup,
  settingsMarkup,
  startMarkup,
} from './template';
import { HAPPY_DURATION_MS, HURT_DURATION_MS, MonkeyAnimator, type FaceState } from './monkey-frames';

export interface GameViewCallbacks {
  onPlay: () => void;
  onExit: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenCollection: () => void;
  onCloseCollection: () => void;
  onKeypadPress: (index: number) => void;
  onRewardDone: () => void;
  playSound: (name: SfxName) => void;
  settings: SettingsCallbacks;
}

const $ = <T extends HTMLElement>(selector: string, root: ParentNode): T => {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`缺少元素：${selector}`);
  return el;
};

/** 游戏主界面渲染：把 core 事件翻译成 DOM 操作与动效 */
export class GameView {
  readonly settings: SettingsView;
  readonly start: StartView;
  readonly collection: CollectionView;

  private readonly gameEl: HTMLElement;
  private readonly qEl: HTMLElement;
  private readonly ansEl: HTMLElement;
  private readonly digitEls: HTMLElement[];
  private readonly scoreEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly comboEl: HTMLElement;
  private readonly foodsEl: HTMLElement;
  private readonly monkeyEl: HTMLElement;
  private readonly stickEl: HTMLElement;
  private readonly slotEls: HTMLElement[];
  private readonly timerFillEl: HTMLElement;
  private readonly timerNumEl: HTMLElement;
  private readonly timerBarEl: HTMLElement;
  private readonly keys: HTMLButtonElement[];
  private readonly effects: Effects;
  private readonly reward: RewardView;
  private readonly animator: MonkeyAnimator;

  private currentFoods: Food[] = [];
  private lastScore = 0;
  /** 基础状态（由 core 的 monkey 事件决定） */
  private baseState: MonkeyState = 'expectant';
  /** 当前已写入 DOM 的状态，用于避免无意义地重加 class 把动画打断 */
  private applied: FaceState | null = null;
  /** 临时覆盖状态：开心 / 挨锤，播完回到 baseState */
  private override: 'happy' | 'hurt' | null = null;
  /** 晕倒后锁住表现：不再响应受击/庆祝，也不被答对后的期待状态顶掉，直到食物落位 */
  private faintLock = false;
  private overrideTimer = 0;
  private stickTimer = 0;
  private answerTimer = 0;
  /** 倒计时缓存：只有文字/进度/档位变化才写 DOM */
  private lastTimerText = '';
  private lastTimerRatio = -1;
  private lastTimerTier = '';

  constructor(
    root: HTMLElement,
    profile: InputProfile,
    private readonly callbacks: GameViewCallbacks,
  ) {
    root.innerHTML = [
      sceneMarkup(),
      gameMarkup(profile),
      fxMarkup(),
      rewardMarkup(),
      collectionMarkup(),
      settingsMarkup(profile),
      startMarkup(profile),
    ].join('');

    this.gameEl = $('#game', root);
    this.qEl = $('#q', root);
    this.ansEl = $('#ans', root);
    this.scoreEl = $('#score', root);
    this.bestEl = $('#best', root);
    this.comboEl = $('#combo', root);
    this.foodsEl = $('#foods', root);
    this.monkeyEl = $('#mFace', root);
    this.animator = new MonkeyAnimator($<HTMLImageElement>('#mAnim', root));
    this.stickEl = $('#stick', root);
    this.timerFillEl = $('#timerFill', root);
    this.timerNumEl = $('#timerNum', root);
    this.timerBarEl = $('#timerBar', root);
    this.digitEls = [...this.ansEl.querySelectorAll<HTMLElement>('.dbox')];
    this.slotEls = [...$('#slots', root).children] as HTMLElement[];

    const lightMode = profile === 'tv';
    this.effects = new Effects($('#fx', root), $('#flash', root), $('#toast', root), this.gameEl, lightMode);
    this.reward = new RewardView(
      $('#rewardFx', root),
      $('#rewardEmoji', root),
      $('#rewardTitle', root),
      $('#rewardSub', root),
      this.foodsEl,
      $('.monkey-area', root),
      lightMode,
    );
    this.settings = new SettingsView(root, callbacks.settings);
    this.collection = new CollectionView(root, callbacks.onCloseCollection);
    this.start = new StartView(root, {
      onPlay: callbacks.onPlay,
      onExit: callbacks.onExit,
      onOpenCollection: callbacks.onOpenCollection,
    });

    this.keys = buildKeypad($('#pad', root));
    this.keys.forEach((button, index) => {
      button.addEventListener('click', () => callbacks.onKeypadPress(index));
    });

    $('#startBtn', root).addEventListener('click', () => callbacks.onRestart());
    $('#settingsBtn', root).addEventListener('click', () => callbacks.onOpenSettings());
    $('#collectionBtn', root).addEventListener('click', () => callbacks.onOpenCollection());
  }

  get rewardActive(): boolean {
    return this.reward.isActive;
  }

  /** 点击 / 按键跳过全屏奖励 */
  skipReward(): void {
    this.reward.skip();
  }

  // ==================== 渲染入口 ====================

  apply(events: readonly GameEvent[]): void {
    for (const event of events) this.handle(event);
  }

  private handle(event: GameEvent): void {
    switch (event.type) {
      case 'game:start':
        this.start.hide();
        break;
      case 'game:reset':
        this.resetVisuals();
        break;
      case 'round:start':
        this.renderQuestion(event.question);
        break;
      case 'input':
        this.renderInput(event.value);
        if (event.digit) this.flashKey(event.digit);
        break;
      case 'answer:correct':
        this.flashAnswer('ok', 650);
        this.popQuestion();
        break;
      case 'answer:wrong':
        this.flashAnswer('bad', 1100);
        this.shakeQuestion();
        if (!this.faintLock) this.hurt();
        break;
      case 'answer:timeout':
        this.ansEl.classList.remove('flash-ok', 'flash-bad');
        if (!this.faintLock) this.hurt();
        break;
      case 'score':
        this.renderScore(event.score, event.best);
        break;
      case 'combo':
        this.renderCombo(event.combo, event.tier);
        break;
      case 'slots':
        this.renderSlots(event.slots);
        break;
      case 'foods':
        this.renderFoods(event.foods);
        break;
      case 'monkey':
        this.renderMonkey(event.state);
        break;
      case 'smack':
        this.smack();
        break;
      case 'reward':
        this.showReward(event.food, event.rare, event.sub);
        break;
      case 'reward:end':
        break;
      case 'collection':
        if (this.collection.isOpen) this.collection.render(event.collection, event.counts);
        break;
      case 'focus':
        this.focusKey(event.index);
        break;
      case 'lock':
        break;
      case 'flash':
        this.effects.flash(event.kind);
        break;
      case 'shake':
        this.effects.shake();
        break;
      case 'burst':
        this.effects.burst();
        break;
      case 'celebrate':
        this.effects.flash('ok');
        this.effects.burst();
        this.happy();
        break;
      case 'floatScore':
        this.effects.floatScore(event.text, this.scoreEl);
        break;
      case 'sound':
        this.callbacks.playSound(event.name);
        break;
      case 'toast':
        this.effects.toast(event.text, event.ms);
        break;
      case 'settings:open':
      case 'settings:close':
        break;
      default:
        break;
    }
  }

  /** 倒计时刷新（调用方已限频）：只在文字 / 进度档 / 颜色档变化时写 DOM */
  renderTimer(remain: number, limit: number): void {
    const ratio = Math.max(0, Math.min(1, remain / limit));
    const text = `${Math.ceil(remain)}s`;
    if (text !== this.lastTimerText) {
      this.timerNumEl.textContent = text;
      this.lastTimerText = text;
    }
    // transform 不触发布局，且量化到千分位避免无意义的合成更新
    const rounded = Math.round(ratio * 1000) / 1000;
    if (rounded !== this.lastTimerRatio) {
      this.timerFillEl.style.transform = `scaleX(${rounded})`;
      this.lastTimerRatio = rounded;
    }
    const tier = ratio <= 0.28 ? 'danger' : ratio <= 0.55 ? 'warn' : '';
    if (tier !== this.lastTimerTier) {
      this.timerBarEl.classList.toggle('warn', tier === 'warn');
      this.timerBarEl.classList.toggle('danger', tier === 'danger');
      this.lastTimerTier = tier;
    }
  }

  // ==================== 具体渲染 ====================

  private renderQuestion(question: Question): void {
    this.qEl.textContent = `${question.a} ${question.op} ${question.b} = ?`;
    this.ansEl.classList.remove('flash-ok', 'flash-bad');
    this.qEl.classList.remove('shake');
    this.qEl.classList.remove('pop');
    void this.qEl.offsetWidth;
    this.qEl.classList.add('pop');
  }

  private renderInput(value: string): void {
    this.digitEls.forEach((el, i) => {
      const ch = value[i] ?? '';
      el.textContent = ch;
      el.classList.toggle('on', ch !== '');
    });
    if (value === '') this.digitEls[0].textContent = '?';
  }

  private renderScore(score: number, best: number): void {
    this.scoreEl.textContent = String(score);
    this.bestEl.textContent = String(best);
    if (score !== this.lastScore && score > 0) {
      this.scoreEl.classList.remove('bump');
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('bump');
    }
    this.lastScore = score;
  }

  private renderCombo(combo: number, tier: 0 | 1 | 2 | 3): void {
    this.comboEl.classList.remove('tier1', 'tier2', 'tier3');
    if (combo <= 0) {
      this.comboEl.textContent = '🔥 连击 ×1';
      this.comboEl.classList.remove('show');
      return;
    }
    this.comboEl.textContent = `🔥 连击 ×${combo}`;
    this.comboEl.classList.add('show');
    if (tier > 0) this.comboEl.classList.add(`tier${tier}`);
    this.comboEl.classList.remove('bump');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('bump');
  }

  private renderSlots(slots: number): void {
    this.slotEls.forEach((el, i) => el.classList.toggle('filled', i < slots));
  }

  private renderFoods(foods: readonly Food[]): void {
    if (foods.length === this.currentFoods.length && foods.every((f, i) => f.index === this.currentFoods[i]?.index)) {
      return;
    }
    this.foodsEl.innerHTML = '';
    foods.forEach((food) => {
      const span = document.createElement('span');
      span.className = `food${food.rare ? ' rare' : ''}`;
      span.textContent = food.emoji;
      this.foodsEl.appendChild(span);
    });
    this.currentFoods = foods.slice();
  }

  private renderMonkey(state: MonkeyState): void {
    // 晕倒后只认食物落位；答对累加精力圈带来的 expectant 不顶掉趴地表现
    if (this.faintLock && state !== 'faint') return;
    this.baseState = state;
    if (state === 'faint') this.faintLock = true;
    this.applyFace();
  }

  /** 统一管理状态 class：同一时刻只留一个，避免 happy/hurt 叠加 */
  private applyFace(): void {
    const state = this.faintLock ? 'faint' : this.override ?? this.baseState;
    if (state === this.applied) return; // 状态没变就不动 DOM，免得把两帧动画重启
    this.applied = state;
    const el = this.monkeyEl;
    el.classList.remove('expectant', 'happy', 'hurt', 'faint');
    if (state !== 'normal') el.classList.add(state);
    this.animator.play(state);
  }

  private clearOverride(): void {
    window.clearTimeout(this.overrideTimer);
    this.override = null;
  }

  private faceOverride(kind: 'happy' | 'hurt', ms: number): void {
    if (this.faintLock) return;
    this.override = kind;
    window.clearTimeout(this.overrideTimer);
    this.applyFace();
    this.overrideTimer = window.setTimeout(() => {
      this.override = null;
      this.applyFace();
    }, ms);
  }

  private flashAnswer(kind: 'ok' | 'bad', ms: number): void {
    this.ansEl.classList.remove('flash-ok', 'flash-bad');
    void this.ansEl.offsetWidth;
    this.ansEl.classList.add(kind === 'ok' ? 'flash-ok' : 'flash-bad');
    window.clearTimeout(this.answerTimer);
    this.answerTimer = window.setTimeout(() => this.ansEl.classList.remove('flash-ok', 'flash-bad'), ms);
  }

  private popQuestion(): void {
    this.qEl.classList.remove('pop');
    void this.qEl.offsetWidth;
    this.qEl.classList.add('pop');
  }

  private shakeQuestion(): void {
    this.qEl.classList.remove('shake');
    void this.qEl.offsetWidth;
    this.qEl.classList.add('shake');
  }

  private smack(): void {
    // 抢食物的惩罚表现（锤子敲一下）；猴子挨锤的形象由 hurt() 负责
    this.stickEl.classList.remove('smack');
    void this.stickEl.offsetWidth;
    this.stickEl.classList.add('smack');
    window.clearTimeout(this.stickTimer);
    this.stickTimer = window.setTimeout(() => this.stickEl.classList.remove('smack'), 700);
  }

  /** 答错 / 超时：播放 U00–U05 受击序列，播完回到基础状态 */
  private hurt(): void {
    this.faceOverride('hurt', HURT_DURATION_MS);
  }

  private happy(): void {
    this.faceOverride('happy', HAPPY_DURATION_MS);
  }

  private showReward(food: Food, rare: boolean, sub: string): void {
    const title = rare ? `稀有奖励！${food.label}` : `获得${food.label}！`;
    this.reward.show(
      { food, title, sub, gold: rare },
      {
        onLand: (landed) => this.landFood(landed),
        onDone: () => this.callbacks.onRewardDone(),
      },
    );
  }

  /** 食物落到猴子旁边：显示食物 + 猴子开心动画 */
  private landFood(food: Food): void {
    this.foodsEl.innerHTML = '';
    const span = document.createElement('span');
    span.className = `food${food.rare ? ' rare' : ''}`;
    span.textContent = food.emoji;
    this.foodsEl.appendChild(span);
    this.currentFoods = [food];

    // 食物落位才解除晕倒锁，回到正常状态
    this.faintLock = false;
    this.clearOverride();
    this.renderMonkey('normal');
    this.happy();
    this.happyStar();
    this.callbacks.playSound('redraw');
  }

  private happyStar(): void {
    const star = document.createElement('span');
    star.style.position = 'absolute';
    star.style.fontSize = '38px';
    star.textContent = '⭐';
    star.style.left = `${50 + Math.floor(Math.random() * 30)}%`;
    star.style.top = '5%';
    star.style.animation = 'pop .4s';
    this.foodsEl.appendChild(star);
    window.setTimeout(() => star.remove(), 800);
  }

  private focusKey(index: number): void {
    this.keys.forEach((button, i) => button.classList.toggle('focus', i === index));
  }

  private flashKey(digit: string): void {
    const button = this.keys.find((b) => b.dataset.k === digit);
    if (!button) return;
    button.classList.add('hit');
    window.setTimeout(() => button.classList.remove('hit'), 130);
  }

  private resetVisuals(): void {
    this.lastScore = 0;
    this.currentFoods = [];
    this.foodsEl.innerHTML = '';
    this.ansEl.classList.remove('flash-ok', 'flash-bad');
    this.qEl.classList.remove('shake', 'pop');
    this.clearOverride();
    this.faintLock = false;
    this.monkeyEl.classList.remove('expectant', 'happy', 'hurt', 'faint');
    this.applied = null;
    this.animator.stop();
    this.stickEl.classList.remove('smack');
    this.effects.clearToast();
    this.reward.cancel();
    this.lastTimerText = '';
    this.lastTimerRatio = -1;
    this.lastTimerTier = '';
  }

  /** 重新开始 / 开场时收起奖励层 */
  cancelReward(): void {
    this.reward.cancel();
  }

  setExitArmed(armed: boolean): void {
    this.settings.setExitArmed(armed);
    this.start.setExitArmed(armed);
  }

  notify(text: string, ms: number): void {
    this.effects.toast(text, ms);
  }

  /** 卸载：清掉所有待执行的视觉定时器，避免离开后仍在改已移除的节点 */
  destroy(): void {
    window.clearTimeout(this.overrideTimer);
    window.clearTimeout(this.stickTimer);
    window.clearTimeout(this.answerTimer);
    this.animator.stop();
    this.effects.clearToast();
    this.reward.cancel();
  }
}
