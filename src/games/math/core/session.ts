import type { GameEvent } from './events';
import { addFoodCount, drawFood, FOOD_POOL, normalizeFoodCounts, unlockFood } from './foods';
import { DEFAULT_FOCUS, indexOfKey, KEYPAD_KEYS, moveFocus as moveKeypadFocus, type Direction } from './keypad';
import { monkeyStateOf, penalize, stealFood } from './meter';
import { generateQuestion } from './question';
import { mathRng, type Rng } from '@/shared/core/rng';
import { addScore } from '@/shared/core/scoring';
import {
  comboGain,
  comboMilestone,
  comboTier,
  RARE_BONUS,
  SLOT_INITIAL,
  SLOT_MAX,
} from './scoring';
import {
  cycleSubMode,
  DEFAULT_SETTINGS,
  DIFFICULTY_LABEL,
  nextDifficulty,
  timeLimitOf,
  toggleAddLevel,
} from './settings';
import type { AddLevel, Difficulty, Food, MonkeyState, Question, Settings, SubMode } from './types';
import type { SfxName } from '@/shared/core/sfx';

export interface GameState {
  started: boolean;
  question: Question;
  input: string;
  solved: boolean;
  locked: boolean;
  score: number;
  best: number;
  newRecord: boolean;
  combo: number;
  correctStreak: number;
  wrongStreak: number;
  slots: number;
  foods: Food[];
  monkey: MonkeyState;
  timeLimit: number;
  timeRemaining: number;
  settings: Settings;
  collection: number[];
  /** 每种食物累计获得次数，下标 = 食物 id（index） */
  foodCounts: number[];
  focusIndex: number;
  settingsOpen: boolean;
  /** 图鉴是独立页，对局中与开场页都能打开 */
  collectionOpen: boolean;
  rewardActive: boolean;
}

export interface SessionInit {
  rng?: Rng;
  settings?: Settings;
  best?: number;
  collection?: ReadonlyArray<number>;
  foodCounts?: ReadonlyArray<number>;
}

interface PendingTask {
  at: number;
  run: (now: number) => void;
}

const MONKEY_SOUND: Record<MonkeyState, SfxName> = {
  normal: 'normal',
  expectant: 'expectant',
  faint: 'faint',
};

/**
 * 全部玩法逻辑都在这里：
 * - 不碰 DOM、不碰 localStorage、不自己起定时器（时间由外部 `update(now)` 注入）
 * - 通过 `drain()` 把过程事件交给表现层
 */
export class GameSession {
  private readonly rng: Rng;
  private st: GameState;
  private events: GameEvent[] = [];
  private lastQuestionKey = '';
  private foodBag: number[] = [];
  private pendingTasks: PendingTask[] = [];

  private timerRunning = false;
  private timerStartedAt = 0;
  private pausedRemaining: number | null = null;

  /** 设置页 / 全屏奖励打开时挂起新题 */
  private overlayBlocked = false;
  private pendingNext = false;
  /** 全屏奖励结束后才真正落位的食物 */
  private pendingRewardFood: Food | null = null;
  private collectionSet: Set<number>;

  constructor(init: SessionInit = {}) {
    this.rng = init.rng ?? mathRng;
    const settings = { ...DEFAULT_SETTINGS, ...init.settings };
    this.collectionSet = new Set(init.collection ?? []);
    this.st = {
      started: false,
      question: generateQuestion(settings, this.rng),
      input: '',
      solved: false,
      locked: false,
      score: 0,
      best: init.best ?? 0,
      newRecord: false,
      combo: 0,
      correctStreak: 0,
      wrongStreak: 0,
      slots: SLOT_INITIAL,
      foods: [],
      monkey: 'expectant',
      timeLimit: timeLimitOf(settings),
      timeRemaining: timeLimitOf(settings),
      settings,
      collection: [...this.collectionSet],
      foodCounts: normalizeFoodCounts(init.foodCounts),
      focusIndex: DEFAULT_FOCUS,
      settingsOpen: false,
      collectionOpen: false,
      rewardActive: false,
    };

    // 初始界面状态：开场页背后已经摆好第一题
    this.emit({ type: 'round:start', question: this.st.question });
    this.emit({ type: 'input', value: '' });
    this.emit({ type: 'focus', index: this.st.focusIndex });
    this.emit({ type: 'score', score: 0, best: this.st.best });
    this.emit({ type: 'slots', slots: this.st.slots });
    this.emit({ type: 'foods', foods: [] });
    this.emit({ type: 'combo', combo: 0, tier: 0 });
    this.emit({ type: 'monkey', state: this.st.monkey });
  }

  get state(): Readonly<GameState> {
    return this.st;
  }

  /** 取出并清空事件队列 */
  drain(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ==================== 生命周期 ====================

  start(now: number): void {
    if (this.st.started) return;
    this.st.started = true;
    this.emit({ type: 'game:start' });
    this.reset(now);
  }

  restart(now: number): void {
    this.st.started = true;
    this.reset(now);
    this.emit({ type: 'toast', text: '重新开始', ms: 1100 });
  }

  /** 帧推进：处理到期任务 + 倒计时 */
  update(now: number): void {
    for (;;) {
      const next = this.pendingTasks[0];
      if (!next || next.at > now) break;
      this.pendingTasks.shift();
      next.run(now);
    }
    if (!this.timerRunning) return;
    const remain = Math.max(0, this.st.timeLimit - (now - this.timerStartedAt) / 1000);
    this.st.timeRemaining = remain;
    if (remain <= 0) {
      this.timerRunning = false;
      this.onTimeout(now);
    }
  }

  private reset(now: number): void {
    this.pendingTasks = [];
    this.pausedRemaining = null;
    this.overlayBlocked = false;
    this.pendingNext = false;
    this.pendingRewardFood = null;
    this.foodBag = [];
    this.timerRunning = false;

    this.st.started = true;
    this.st.rewardActive = false;
    this.st.settingsOpen = false;
    this.st.collectionOpen = false;
    this.st.score = 0;
    this.st.combo = 0;
    this.st.correctStreak = 0;
    this.st.wrongStreak = 0;
    this.st.slots = SLOT_INITIAL;
    this.st.foods = [];
    this.st.newRecord = false;
    this.st.solved = false;
    this.st.locked = false;
    this.st.input = '';
    this.st.timeLimit = timeLimitOf(this.st.settings);
    this.st.timeRemaining = this.st.timeLimit;
    this.st.monkey = monkeyStateOf(this.st);

    this.emit({ type: 'game:reset' });
    this.emit({ type: 'score', score: this.st.score, best: this.st.best });
    this.emit({ type: 'slots', slots: this.st.slots });
    this.emit({ type: 'foods', foods: [] });
    this.emit({ type: 'combo', combo: 0, tier: 0 });
    this.emit({ type: 'monkey', state: this.st.monkey });
    this.emit({ type: 'sound', name: MONKEY_SOUND[this.st.monkey] });
    this.newQuestion(now);
    this.emit({ type: 'sound', name: 'redraw' });
  }

  // ==================== 出题 / 倒计时 ====================

  private newQuestion(now: number): void {
    const q = generateQuestion(this.st.settings, this.rng, this.lastQuestionKey);
    this.lastQuestionKey = q.key;
    this.st.question = q;
    this.st.input = '';
    this.st.solved = false;
    this.st.focusIndex = DEFAULT_FOCUS;
    this.emit({ type: 'round:start', question: q });
    this.emit({ type: 'input', value: '' });
    this.emit({ type: 'focus', index: this.st.focusIndex });
    this.startTimer(now);
  }

  private startTimer(now: number): void {
    this.st.timeLimit = timeLimitOf(this.st.settings);
    this.st.timeRemaining = this.st.timeLimit;
    this.timerStartedAt = now;
    this.timerRunning = true;
  }

  private stopTimer(): void {
    this.timerRunning = false;
  }

  private pauseTimer(now: number): void {
    if (!this.timerRunning) return;
    this.pausedRemaining = Math.max(0, this.st.timeLimit - (now - this.timerStartedAt) / 1000);
    this.timerRunning = false;
    this.st.timeRemaining = this.pausedRemaining;
  }

  private resumeTimer(now: number): void {
    if (this.pausedRemaining === null) return;
    const remain = Math.min(this.pausedRemaining, this.st.timeLimit);
    this.pausedRemaining = null;
    if (remain <= 0) {
      this.startTimer(now);
      return;
    }
    this.st.timeRemaining = remain;
    this.timerStartedAt = now - (this.st.timeLimit - remain) * 1000;
    this.timerRunning = true;
  }

  // ==================== 输入 ====================

  pressDigit(digit: string, now: number): void {
    if (!this.st.started || this.st.locked) return;
    if (this.st.input.length >= 2) return;
    this.emit({ type: 'sound', name: 'click' });
    this.st.input += digit;
    this.emit({ type: 'input', value: this.st.input, digit });
    // 答案最多两位：第二位输入后直接判定
    if (this.st.input.length === 2) this.submit(now);
  }

  backspace(): void {
    if (!this.st.started || this.st.locked) return;
    if (this.st.input === '') return;
    this.emit({ type: 'sound', name: 'click' });
    this.st.input = this.st.input.slice(0, -1);
    this.emit({ type: 'input', value: this.st.input });
  }

  submit(now: number): void {
    if (!this.st.started || this.st.locked) return;
    // 已答对（关闭自动下一题时）提交键直接进入下一题
    if (this.st.solved) {
      this.requestNextRound(now);
      return;
    }
    if (this.st.input === '') {
      this.emit({ type: 'toast', text: '先输入答案', ms: 1100 });
      return;
    }
    if (Number(this.st.input) === this.st.question.answer) this.onCorrect(now);
    else this.onWrong(now);
  }

  setFocus(index: number): void {
    const total = KEYPAD_KEYS.length;
    this.st.focusIndex = ((index % total) + total) % total;
    this.emit({ type: 'focus', index: this.st.focusIndex });
  }

  moveFocus(dir: Direction): void {
    this.setFocus(moveKeypadFocus(this.st.focusIndex, dir));
  }

  /** 键盘直接输入数字时，焦点跟随该数字 */
  focusDigit(digit: string): void {
    const at = indexOfKey(digit);
    if (at >= 0) this.setFocus(at);
  }

  get focusedDigit(): string {
    return KEYPAD_KEYS[this.st.focusIndex];
  }

  // ==================== 答对 / 答错 / 超时 ====================

  private onCorrect(now: number): void {
    this.stopTimer();
    const wasFaint = this.st.monkey === 'faint';
    this.st.solved = true;
    this.st.combo += 1;
    this.st.correctStreak += 1;
    this.st.wrongStreak = 0;

    const gain = comboGain(this.st.combo);
    const bonus = comboMilestone(this.st.combo);
    const milestone = bonus > 0 ? this.st.combo : 0;

    this.emit({ type: 'answer:correct', gain, bonus, milestone });
    this.emit({ type: 'combo', combo: this.st.combo, tier: comboTier(this.st.combo) });
    const record = this.gainScore(gain + bonus);
    this.emit({ type: 'floatScore', text: `+${gain}` });
    this.emit({ type: 'sound', name: 'ok' });
    if (milestone) {
      this.emit({ type: 'celebrate', kind: 'combo' });
      this.emit({ type: 'floatScore', text: `连击 ×${milestone} +${bonus}` });
      this.emit({ type: 'sound', name: 'redraw' });
    }

    // 答对固定填 1 个圈，填满五个随机奖励食物
    this.st.slots = Math.min(SLOT_MAX, this.st.slots + 1);
    this.emit({ type: 'slots', slots: this.st.slots });
    if (wasFaint) this.applyMonkey(monkeyStateOf(this.st));

    if (this.st.slots === SLOT_MAX) {
      // 供食时只回收后 3 个圈，前 2 个保持填充
      this.schedule(now + 320, () => this.grantReward());
    }

    this.setLocked(true);
    const delay = this.st.settings.autoNext ? (wasFaint ? 1700 : 650) : 0;
    this.schedule(now + delay, (t) => {
      this.setLocked(false);
      if (this.st.settings.autoNext) this.requestNextRound(t);
    });

    if (wasFaint) this.emit({ type: 'toast', text: '答对啦！小猴子醒过来了', ms: 1500 });

    const messages: string[] = [];
    if (record) messages.push('🏆 新纪录');
    if (milestone) messages.push(`🔥 ${milestone} 连击 +${bonus}`);
    if (messages.length > 0) {
      this.emit({ type: 'toast', text: messages.join('　'), ms: 1600 });
    } else if (!this.st.settings.autoNext) {
      this.emit({ type: 'toast', text: '答对啦！按 B 或 Enter 继续', ms: 1600 });
    }
  }

  private onWrong(now: number): void {
    this.stopTimer();
    this.setLocked(true);
    this.st.combo = 0;
    this.st.wrongStreak += 1;
    this.st.correctStreak = 0;

    const result = penalize(this.st);
    this.st.slots = result.slots;
    this.st.foods = result.foods;
    this.emit({ type: 'slots', slots: this.st.slots });
    this.emit({ type: 'foods', foods: this.st.foods });
    const stateChanged = this.applyMonkey(monkeyStateOf(this.st));

    this.emit({ type: 'combo', combo: 0, tier: 0 });
    this.emit({ type: 'answer:wrong', penalty: result.penalty, faint: this.st.monkey === 'faint' });
    this.emit({ type: 'flash', kind: 'bad' });
    this.emit({ type: 'shake' });
    this.emit({ type: 'sound', name: 'bad' });
    this.emit({
      type: 'toast',
      text:
        result.penalty === 'food'
          ? '答错啦！圆圈已清空，扣掉一个食物，再试一次'
          : '答错啦！扣掉一个圈，再试一次',
      ms: 1400,
    });
    if (result.penalty !== 'none' && !stateChanged) this.emit({ type: 'sound', name: 'lose' });

    // 饿晕状态：保持晕倒，不重新倒计时，答对才能叫醒它
    if (this.st.monkey === 'faint') {
      this.setLocked(true);
      this.schedule(now + 1100, () => {
        this.st.input = '';
        this.emit({ type: 'input', value: '' });
        this.setLocked(false);
      });
      return;
    }

    // 连错 >=3 → 打棒子并抢走食物
    if (this.st.wrongStreak >= 3) this.smack();

    this.schedule(now + 1100, (t) => {
      this.st.input = '';
      this.emit({ type: 'input', value: '' });
      if (this.st.monkey === 'faint') {
        this.setLocked(false);
        this.emit({ type: 'toast', text: '💫 小猴子饿晕了！答对一题就能叫醒它', ms: 2400 });
        return;
      }
      this.setLocked(false);
      this.startTimer(t);
    });
  }

  private onTimeout(now: number): void {
    const result = penalize(this.st);
    this.st.slots = result.slots;
    this.st.foods = result.foods;
    this.emit({ type: 'slots', slots: this.st.slots });
    this.emit({ type: 'foods', foods: this.st.foods });
    const stateChanged = this.applyMonkey(monkeyStateOf(this.st));

    this.emit({ type: 'answer:timeout', penalty: result.penalty, faint: this.st.monkey === 'faint' });
    this.emit({ type: 'shake' });
    this.setLocked(true);
    if (result.penalty !== 'none' && !stateChanged) this.emit({ type: 'sound', name: 'lose' });

    if (this.st.monkey === 'faint') {
      this.setLocked(false);
      this.emit({ type: 'toast', text: '💫 小猴子饿晕了！答对一题就能叫醒它', ms: 2400 });
      return;
    }

    this.emit({
      type: 'toast',
      text:
        result.penalty === 'food'
          ? '⏰ 时间到！圆圈已清空，扣掉一个食物'
          : '⏰ 时间到！小猴子饿肚子了，扣掉一个圈',
      ms: 1600,
    });

    // 不换题，同一道题重新开始倒计时
    this.schedule(now + 1200, (t) => {
      this.setLocked(false);
      this.startTimer(t);
    });
  }

  private smack(): void {
    const { foods, lost } = stealFood(this.st.foods);
    this.st.foods = foods;
    this.emit({ type: 'smack', wrongStreak: this.st.wrongStreak, lost });
    this.emit({ type: 'foods', foods });
    this.applyMonkey(monkeyStateOf(this.st));
    this.emit({ type: 'sound', name: 'smack' });
    this.emit({
      type: 'toast',
      text: lost
        ? `🙈 连错${this.st.wrongStreak}题，${lost.emoji}被抢走了！`
        : `连错${this.st.wrongStreak}题挨打了！`,
      ms: 1300,
    });
  }

  // ==================== 奖励 ====================

  private grantReward(): void {
    // 供给食物时回收后 3 个圈
    this.st.slots = SLOT_INITIAL;
    this.emit({ type: 'slots', slots: this.st.slots });

    const drawn = drawFood(this.foodBag, this.rng);
    this.foodBag = drawn.bag;
    const food = drawn.food;

    const unlocked = unlockFood(this.st.collection, food.index);
    this.st.collection = unlocked.collection;
    this.st.foodCounts = addFoodCount(this.st.foodCounts, food.index);
    if (unlocked.isNew) this.collectionSet.add(food.index);
    this.emit({ type: 'collection', collection: this.st.collection, counts: this.st.foodCounts });

    let recordNow = false;
    if (food.rare) {
      recordNow = this.gainScore(RARE_BONUS);
      this.emit({ type: 'floatScore', text: '稀有 +30' });
    }

    const sub =
      '集满五个圈' +
      (food.rare ? ' · 额外 +30 分' : '') +
      (unlocked.isNew ? ' · 图鉴解锁' : '') +
      (recordNow ? ' · 新纪录' : '');

    this.pendingRewardFood = food;
    this.st.rewardActive = true;
    this.overlayBlocked = true;
    this.emit({ type: 'reward', food, isNew: unlocked.isNew, rare: food.rare, sub });
    this.emit({ type: 'sound', name: 'redraw' });
  }

  /** 全屏奖励动画结束后由表现层回调：落位食物、恢复输入、补出挂起的新题 */
  finishReward(now: number): void {
    if (!this.st.rewardActive) return;
    this.st.rewardActive = false;
    this.overlayBlocked = false;
    this.emit({ type: 'reward:end' });

    if (this.pendingRewardFood) {
      this.st.foods = [this.pendingRewardFood];
      this.pendingRewardFood = null;
      this.emit({ type: 'foods', foods: this.st.foods });
      this.applyMonkey(monkeyStateOf(this.st));
    }
    if (this.pendingNext) {
      this.pendingNext = false;
      this.newQuestion(now);
    }
  }

  // ==================== 设置 ====================

  openSettings(now: number): void {
    if (this.st.settingsOpen || this.st.collectionOpen || this.st.rewardActive || !this.st.started) return;
    this.st.settingsOpen = true;
    this.overlayBlocked = true;
    this.pauseTimer(now);
    this.emit({ type: 'settings:open' });
    this.emit({ type: 'sound', name: 'click' });
  }

  closeSettings(now: number): void {
    if (!this.st.settingsOpen) return;
    this.st.settingsOpen = false;
    this.overlayBlocked = false;
    this.emit({ type: 'settings:close' });
    this.emit({ type: 'sound', name: 'click' });
    if (this.pendingNext) {
      this.pendingNext = false;
      this.newQuestion(now);
    } else {
      this.resumeTimer(now);
    }
  }

  /** 清除记录：最高分、图鉴解锁与获得次数归零，音量/难度等设置保持不变 */
  clearRecords(now: number): void {
    this.collectionSet.clear();
    this.st.collection = [];
    this.st.foodCounts = FOOD_POOL.map(() => 0);
    this.st.best = 0;
    this.st.newRecord = false;

    // 复用一局的复位流程，分数/圈/食物/连击/倒计时全部归零并出好第一题
    this.reset(now);
    this.st.started = false; // 记录清空后回到开场页，避免新分数立刻又变成最高分
    this.stopTimer();

    this.emit({ type: 'collection', collection: [], counts: this.st.foodCounts });
    this.emit({ type: 'settings:close' });
    this.emit({ type: 'toast', text: '记录已清除', ms: 1600 });
  }

  /** 打开图鉴：对局中暂停倒计时，开场页（未开始）同样可以打开 */
  openCollection(now: number): void {
    if (this.st.collectionOpen || this.st.settingsOpen || this.st.rewardActive) return;
    this.st.collectionOpen = true;
    this.overlayBlocked = true;
    this.pauseTimer(now);
    this.emit({ type: 'collection:open' });
    this.emit({ type: 'sound', name: 'click' });
  }

  closeCollection(now: number): void {
    if (!this.st.collectionOpen) return;
    this.st.collectionOpen = false;
    this.overlayBlocked = false;
    this.emit({ type: 'collection:close' });
    this.emit({ type: 'sound', name: 'click' });
    if (!this.st.started) return;
    if (this.pendingNext) {
      this.pendingNext = false;
      this.newQuestion(now);
    } else {
      this.resumeTimer(now);
    }
  }

  setDifficulty(difficulty: Difficulty, now: number): void {
    this.st.settings.difficulty = difficulty;
    this.emitSettings();
    this.st.timeLimit = timeLimitOf(this.st.settings);
    if (this.st.settingsOpen) {
      if (this.pausedRemaining !== null) this.pausedRemaining = Math.min(this.pausedRemaining, this.st.timeLimit);
      this.st.timeRemaining = this.pausedRemaining ?? this.st.timeLimit;
    } else if (this.st.monkey === 'faint') {
      // 饿晕状态下不重新倒计时
    } else if (this.timerRunning) {
      this.startTimer(now);
    } else {
      this.st.timeRemaining = this.st.timeLimit;
    }
    this.emit({ type: 'toast', text: `难度：${DIFFICULTY_LABEL[difficulty]}`, ms: 1200 });
  }

  setAddLevel(level: AddLevel, now: number): void {
    this.st.settings.addLevel = level;
    this.emitSettings();
    if (
      !this.st.settingsOpen &&
      this.st.question.op === '+' &&
      !this.st.locked &&
      this.st.monkey !== 'faint'
    ) {
      this.newQuestion(now);
    }
    this.emit({ type: 'toast', text: `加法难度：${level === 1 ? '入门' : '进阶'}`, ms: 1200 });
  }

  /** 减法三档：0 关 / 1 入门 / 2 进阶 */
  setSubMode(mode: SubMode, now: number): void {
    const prev = this.st.settings.subMode;
    this.st.settings.subMode = mode;
    if (prev !== mode) this.emitSettings();
    this.emit({ type: 'toast', text: `减法：${mode === 0 ? '关' : mode === 1 ? '入门' : '进阶'}`, ms: 1200 });
    if (mode === 0) {
      if (this.st.question.op === '−') this.requestNextRound(now);
      return;
    }
    if (
      prev !== mode &&
      this.st.question.op === '−' &&
      !this.st.locked &&
      this.st.monkey !== 'faint' &&
      !this.st.settingsOpen
    ) {
      this.newQuestion(now);
    }
  }

  setSound(on: boolean): void {
    if (this.st.settings.sound === on) return;
    this.st.settings.sound = on;
    this.emitSettings();
  }

  setAutoNext(on: boolean): void {
    if (this.st.settings.autoNext === on) return;
    this.st.settings.autoNext = on;
    this.emitSettings();
  }

  /** 供方向键 / 手柄调档复用 */
  cycleDifficulty(dir: number, now: number): void {
    this.setDifficulty(nextDifficulty(this.st.settings.difficulty, dir), now);
  }

  toggleAddLevel(now: number): void {
    this.setAddLevel(toggleAddLevel(this.st.settings.addLevel), now);
  }

  cycleSubMode(dir: number, now: number): void {
    this.setSubMode(cycleSubMode(this.st.settings.subMode, dir), now);
  }

  // ==================== 内部工具 ====================

  private requestNextRound(now: number): void {
    if (this.overlayBlocked) {
      this.pendingNext = true;
      return;
    }
    this.newQuestion(now);
  }

  private gainScore(delta: number): boolean {
    const result = addScore(this.st.score, this.st.best, delta, this.st.newRecord);
    this.st.score = result.score;
    this.st.best = result.best;
    this.emit({ type: 'score', score: result.score, best: result.best });
    if (result.newRecord) {
      this.st.newRecord = true;
      this.emit({ type: 'celebrate', kind: 'record' });
      this.emit({ type: 'flash', kind: 'ok' });
      this.emit({ type: 'burst' });
      this.emit({ type: 'sound', name: 'redraw' });
    }
    return result.newRecord;
  }

  private setLocked(locked: boolean): void {
    if (this.st.locked === locked) return;
    this.st.locked = locked;
    this.emit({ type: 'lock', locked });
  }

  /** 返回是否发生了状态切换（切换时播放状态音，扣减音交给调用方） */
  private applyMonkey(next: MonkeyState): boolean {
    if (this.st.monkey === next) return false;
    this.st.monkey = next;
    this.emit({ type: 'monkey', state: next });
    this.emit({ type: 'sound', name: MONKEY_SOUND[next] });
    return true;
  }

  private schedule(at: number, run: (now: number) => void): void {
    this.pendingTasks.push({ at, run });
    this.pendingTasks.sort((a, b) => a.at - b.at);
  }

  private emit(event: GameEvent): void {
    this.events.push(event);
  }

  /** 设置变更：表现层收到后负责落盘（core 自己不认识存储） */
  private emitSettings(): void {
    this.emit({ type: 'settings', settings: { ...this.st.settings } });
  }
}
