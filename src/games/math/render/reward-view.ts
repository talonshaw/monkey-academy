import type { Food } from '../core/types';
import { getScale } from '@/shared/ui/stage';

export interface RewardPayload {
  food: Food;
  title: string;
  sub: string;
  gold: boolean;
}

export interface RewardHooks {
  /** 食物落到猴子旁边（飞行结束或跳过时调用一次） */
  onLand: (food: Food) => void;
  /** 整个奖励流程结束 */
  onDone: () => void;
}

const GOLD_ICONS = ['⭐', '✨', '🌟', '💫', '🎇'];
const NORMAL_ICONS = ['⭐', '✨', '🎉', '🌟'];

/** 全屏奖励动画：弹出 → 食物飞向猴子 → 落位（时间轴与原版一致） */
export class RewardView {
  private active = false;
  private startedAt = 0;
  private endTimer = 0;
  private flyTimer = 0;
  private hooks: RewardHooks | null = null;
  private payload: RewardPayload | null = null;
  private landed = false;
  /** 自己持有的飞行动画。兼容 Chromium 66：没有 getAnimations()，只能记录实例手动取消 */
  private flight: Animation | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly emojiEl: HTMLElement,
    private readonly titleEl: HTMLElement,
    private readonly subEl: HTMLElement,
    private readonly foodsEl: HTMLElement,
    private readonly monkeyEl: HTMLElement,
  ) {
    this.root.addEventListener('click', () => this.skip());
  }

  get isActive(): boolean {
    return this.active;
  }

  show(payload: RewardPayload, hooks: RewardHooks): void {
    this.active = true;
    this.landed = false;
    this.startedAt = performance.now();
    this.hooks = hooks;
    this.payload = payload;

    this.emojiEl.textContent = payload.food.emoji;
    this.titleEl.textContent = payload.title;
    this.subEl.textContent = payload.sub;
    this.root.classList.toggle('rare', payload.gold);
    this.root.classList.remove('flying');
    this.stopAnimations();
    this.root.classList.add('show');

    this.confetti(payload.gold);

    const total = payload.gold ? 3000 : 2300;
    const flight = 900;
    window.clearTimeout(this.endTimer);
    window.clearTimeout(this.flyTimer);
    this.endTimer = window.setTimeout(() => this.end(), total);
    this.flyTimer = window.setTimeout(() => this.fly(), total - flight - 20);
  }

  /** 手动跳过：刚弹出 1.2s 内忽略输入，避免误触看不到动画 */
  skip(): void {
    if (!this.active) return;
    if (performance.now() - this.startedAt < 1200) return;
    this.end();
  }

  /** 重新开始时强制收起 */
  cancel(): void {
    if (!this.active) return;
    this.active = false;
    window.clearTimeout(this.endTimer);
    window.clearTimeout(this.flyTimer);
    this.root.classList.remove('show', 'rare', 'flying');
    this.stopAnimations();
    this.hooks = null;
    this.payload = null;
  }

  private fly(): void {
    if (!this.active || !this.payload) return;
    const target = this.measureFoodTarget(this.payload.food);
    const origin = this.emojiEl.getBoundingClientRect();
    if (!origin.width) return;

    const scaleFactor = getScale();
    const dx = ((target.left + target.width / 2) - (origin.left + origin.width / 2)) / scaleFactor;
    const dy = ((target.top + target.height / 2) - (origin.top + origin.height / 2)) / scaleFactor;
    const scale = Math.max(0.16, Math.min(1, target.height / origin.height));

    this.root.classList.add('flying');
    this.stopAnimations();
    const animation = this.emojiEl.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: 0.95 },
      ],
      { duration: 900, easing: 'cubic-bezier(.42,0,.28,1)', fill: 'forwards' },
    );

    // 关闭时机跟随飞行结束，避免计时抖动把轨迹截断
    window.clearTimeout(this.endTimer);
    this.endTimer = window.setTimeout(() => this.end(), 980);
    this.flight = animation;
    // 兼容 Chromium 66：Animation.finished（Chrome 84 起才有）不可用，改挂 onfinish 回调
    animation.onfinish = () => {
      if (this.active) this.land();
    };
  }

  /** 取消自身持有的 WAAPI 动画。
   *  兼容 Chromium 66：getAnimations() 需 Chrome 84，老内核靠能力探测跳过。 */
  private stopAnimations(): void {
    if (this.flight) {
      this.flight.onfinish = null;
      this.flight.cancel();
      this.flight = null;
    }
    const el = this.emojiEl as HTMLElement & { getAnimations?: () => Animation[] };
    if (typeof el.getAnimations === 'function') {
      el.getAnimations().forEach((a) => a.cancel());
    }
  }

  /** 食物位此刻是空的，用临时占位元素量出落点 */
  private measureFoodTarget(food: Food): { left: number; top: number; width: number; height: number } {
    const probe = document.createElement('span');
    probe.className = 'food' + (food.rare ? ' rare' : '');
    probe.textContent = food.emoji;
    probe.style.visibility = 'hidden';
    probe.style.animation = 'none';
    this.foodsEl.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();
    if (rect.width) {
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }
    // 兜底：按猴子右侧推算落点，保证一定有飞行轨迹
    const monkey = this.monkeyEl.getBoundingClientRect();
    return { left: monkey.right + 18, top: monkey.top + monkey.height * 0.55, width: 60, height: 60 };
  }

  private land(): void {
    if (this.landed) return;
    this.landed = true;
    if (this.payload) this.hooks?.onLand(this.payload.food);
  }

  private end(): void {
    if (!this.active) return;
    this.active = false;
    window.clearTimeout(this.endTimer);
    window.clearTimeout(this.flyTimer);
    this.root.classList.remove('show', 'rare', 'flying');
    this.stopAnimations();
    this.land();
    const done = this.hooks?.onDone;
    this.hooks = null;
    this.payload = null;
    done?.();
  }

  private confetti(gold: boolean): void {
    const icons = gold ? GOLD_ICONS : NORMAL_ICONS;
    const count = gold ? 32 : 16;
    for (let i = 0; i < count; i++) {
      const span = document.createElement('span');
      span.className = 'rc';
      span.textContent = icons[Math.floor(Math.random() * icons.length)];
      // 舞台内用 px 定位：vw/vh 相对浏览器窗口，缩放后会错位
      span.style.setProperty('--x', `${((Math.random() * 84 - 42) / 100) * 1920}px`);
      span.style.setProperty('--y', `${((Math.random() * 64 - 18) / 100) * 1080}px`);
      span.style.setProperty('--r', `${Math.floor(Math.random() * 720) - 360}deg`);
      span.style.setProperty('--d', `${900 + Math.floor(Math.random() * 500)}ms`);
      this.root.appendChild(span);
      window.setTimeout(() => span.remove(), 1600);
    }
  }
}
