import type { MonkeyState } from '../core/types';

/** .m-face 上可能出现的外观状态：core 的三种 + 两个临时反应 */
export type FaceState = MonkeyState | 'happy' | 'hurt';

interface Sequence {
  frames: string[];
  /** 每帧时长（毫秒） */
  ms: number;
  loop: boolean;
  /** 一次性动画播完后的定格时长，期间仍显示最后一帧 */
  holdMs?: number;
}

const modules = import.meta.glob<string>('../../../assets/brand/stages/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const byName = new Map<string, string>();
for (const [path, url] of Object.entries(modules)) {
  const name = path.split('/').pop()!.replace(/\.webp$/, '');
  byName.set(name, url);
}

const seq = (prefix: string, count: number, from = 0): string[] =>
  Array.from({ length: count }, (_, i) =>
    byName.get(`${prefix}${String(from + i).padStart(2, '0')}`),
  ).filter((url): url is string => Boolean(url));

/**
 * 循环段放慢到 5fps（200ms/帧）；一次性段 7–8fps；
 * 晕倒入场特意放慢到约 3.3fps（300ms/帧），让前扑和趴平看得清。
 * 晕倒循环 L 帧尚未产出，入场播完定格在 F05（趴平）。
 */
export const FRAME_SEQUENCES: Record<FaceState, Sequence> = {
  normal: { frames: seq('N', 6), ms: 200, loop: true },
  expectant: { frames: seq('E', 6), ms: 200, loop: true },
  happy: { frames: seq('H', 7), ms: 125, loop: false, holdMs: 200 },
  hurt: { frames: seq('U', 6), ms: 140, loop: false, holdMs: 200 },
  faint: { frames: seq('F', 6), ms: 300, loop: false },
};

const durationOf = (state: FaceState): number =>
  FRAME_SEQUENCES[state].frames.length * FRAME_SEQUENCES[state].ms +
  (FRAME_SEQUENCES[state].holdMs ?? 0);

/** 受击表现总时长：6 × 140ms + 200ms 定格 = 1040ms */
export const HURT_DURATION_MS = durationOf('hurt');
/** 开心表现总时长：7 × 125ms + 200ms 定格 = 1075ms */
export const HAPPY_DURATION_MS = durationOf('happy');

const allFrameUrls: string[] = Object.values(FRAME_SEQUENCES).reduce<string[]>(
  (all, sequence) => all.concat(sequence.frames),
  [],
);
const preloaded = new Set<string>();
let fullPreloadScheduled = false;

/** 预加载并提前解码当前状态的所有帧，避免切帧时同步解码卡住老电视 */
function preloadFrames(urls: readonly string[]): void {
  if (typeof Image === 'undefined') return;
  for (const url of urls) {
    if (preloaded.has(url)) continue;
    preloaded.add(url);
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    if (typeof image.decode === 'function') {
      image.decode().catch(() => {
        /* 解码失败不影响正常加载 */
      });
    }
  }
}

/** 单张 <img> 上循环切帧，避免数十个 DOM 图层互相打架 */
export class MonkeyAnimator {
  private timer = 0;
  private index = 0;
  private state: FaceState | null = null;

  constructor(private readonly img: HTMLImageElement) {
    img.decoding = 'async';
    if (!fullPreloadScheduled && typeof window !== 'undefined') {
      fullPreloadScheduled = true;
      // 其余状态的帧延后到首屏渲染之后再预载，避免拖慢启动
      window.setTimeout(() => preloadFrames(allFrameUrls), 400);
    }
  }

  play(state: FaceState, force = false): void {
    if (!force && state === this.state) return;
    this.stop();
    this.state = state;
    this.index = 0;
    preloadFrames(FRAME_SEQUENCES[state].frames);
    this.draw();
    this.tick();
  }

  stop(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.state = null;
  }

  private draw(): void {
    const sequence = this.state && FRAME_SEQUENCES[this.state];
    const frame = sequence?.frames[this.index];
    if (frame) this.img.src = frame;
  }

  private tick(): void {
    const sequence = this.state && FRAME_SEQUENCES[this.state];
    if (!sequence || sequence.frames.length <= 1) return;

    if (!sequence.loop && this.index === sequence.frames.length - 1) {
      // 一次性动画停在末帧；定格计时结束只清状态，不再继续切帧
      if (sequence.holdMs) {
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          this.state = null;
        }, sequence.holdMs);
      }
      return;
    }

    this.timer = window.setTimeout(() => {
      this.index = (this.index + 1) % sequence.frames.length;
      this.draw();
      this.tick();
    }, sequence.ms);
  }
}
