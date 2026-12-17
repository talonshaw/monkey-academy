import { stageCenter, toStagePoint } from './stage';

const CONFETTI_COLORS = ['#ff6b6b', '#ffb43d', '#ffe14d', '#3ddc97', '#5ec8ff', '#c77dff'];
const STAR_ICONS = ['⭐', '✨', '🌟', '💫', '🎉'];

/** 公共特效层结构：闪屏 / 粒子 / 飘分 / 提示条 */
export function fxMarkup(): string {
  return `
<div class="fx" id="fx"></div>
<div class="flash" id="flash"></div>
<div class="toast" id="toast"></div>`;
}

/** 一次性视觉反馈：闪屏、抖动、粒子、飘分、Toast */
export class Effects {
  private toastTimer = 0;

  constructor(
    private readonly fx: HTMLElement,
    private readonly flashEl: HTMLElement,
    private readonly toastEl: HTMLElement,
    private readonly gameEl: HTMLElement,
    /** 电视轻量模式：减少粒子数量，降低合成层与主线程压力 */
    private readonly light = false,
  ) {}

  flash(kind: 'ok' | 'bad'): void {
    this.flashEl.className = 'flash';
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add(kind);
  }

  shake(): void {
    this.gameEl.classList.remove('shake-game');
    void this.gameEl.offsetWidth;
    this.gameEl.classList.add('shake-game');
  }

  /** 在指定锚点（例如积分数字）下方飘出文字 */
  floatScore(text: string, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    // 锚点量到的是视口坐标，飘分层用的是舞台坐标，必须换算后再写入
    const { x, y } = toStagePoint(rect.left + rect.width / 2, rect.bottom + 4);
    const el = document.createElement('div');
    el.className = 'float-score';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.fx.appendChild(el);
    window.setTimeout(() => el.remove(), 1000);
  }

  burst(): void {
    const { x, y } = stageCenter();
    const particleCount = this.light ? 10 : 34;
    const starCount = this.light ? 3 : 7;
    for (let i = 0; i < particleCount; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.borderRadius = Math.random() < 0.4 ? '50%' : '3px';
      this.fx.appendChild(p);
      const angle = Math.random() * Math.PI * 2;
      const dist = 150 + Math.random() * 300;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const duration = 720 + Math.random() * 420;
      const rotate = (Math.random() * 720 - 360).toFixed(0);
      p.animate(
        [
          { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.2) rotate(${rotate}deg)`,
            opacity: 0,
          },
        ],
        { duration, easing: 'cubic-bezier(.18,.9,.3,1)' },
      );
      // 不用 Animation.onfinish（Chromium 66 支持不完整），按动画时长移除
      window.setTimeout(() => p.remove(), duration + 50);
    }

    for (let i = 0; i < starCount; i++) {
      const s = document.createElement('div');
      s.className = 'star';
      s.textContent = STAR_ICONS[Math.floor(Math.random() * STAR_ICONS.length)];
      s.style.left = `${x - 40 + Math.floor(Math.random() * 80)}px`;
      s.style.top = `${y - 40 + Math.floor(Math.random() * 80)}px`;
      this.fx.appendChild(s);
      const dx = (Math.random() - 0.5) * 380;
      const dy = -150 - Math.random() * 250;
      s.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.4) rotate(0)', opacity: 0 },
          { transform: 'translate(-50%,-50%) scale(1.5) rotate(20deg)', opacity: 1, offset: 0.2 },
          {
            transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.6) rotate(60deg)`,
            opacity: 0,
          },
        ],
        { duration: 1150, easing: 'cubic-bezier(.2,.8,.4,1)' },
      );
      window.setTimeout(() => s.remove(), 1200);
    }
  }

  toast(text: string, ms = 1100): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  clearToast(): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.classList.remove('show');
  }
}
