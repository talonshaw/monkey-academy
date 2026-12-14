import { KEYPAD_ROWS } from '../core/keypad';
import { FOOD_POOL } from '../core/foods';
import type { InputProfile } from '@/shared/platform/input';

import normalImg from '@assets/brand/monkey-normal.webp';
import expectantImg from '@assets/brand/monkey-expectant.webp';
import happyImg from '@assets/brand/monkey-happy.webp';
import faintImg from '@assets/brand/monkey-faint.webp';
import hurtFrame1 from '@assets/brand/monkey-hurt-1.webp';
import hurtFrame2 from '@assets/brand/monkey-hurt-2.webp';

/**
 * 猴子形象：位图统一按「头宽 344、脚底对齐」处理过，这里完全叠放，
 * 由 .m-face 上的状态 class 决定显示哪一张（同一时刻只会有一个状态 class）。
 */
const MONKEY_IMAGES = [
  { state: 'normal', src: normalImg },
  { state: 'expectant', src: expectantImg },
  { state: 'happy', src: happyImg },
  { state: 'faint', src: faintImg },
] as const;

/**
 * 挨锤两帧（难过 → 充气锤砸下）。
 * 换素材只改这个数组里的文件路径，动画时长在 arena.css 的 --hurt-frame。
 * 画布是 620×620（举锤更高更宽），CSS 里按 0.5 缩放居中 + 底部对齐。
 */
export const HURT_FRAMES = [
  { cls: 'm-img-hurt-a', src: hurtFrame1 },
  { cls: 'm-img-hurt-b', src: hurtFrame2 },
] as const;

const MONKEY_LAYERS = [
  ...MONKEY_IMAGES.map(
    (img) =>
      `<img class="m-img m-img-${img.state}" src="${img.src}" alt="" aria-hidden="true" draggable="false">`,
  ),
  ...HURT_FRAMES.map(
    (frame) =>
      `<img class="m-img ${frame.cls}" src="${frame.src}" alt="" aria-hidden="true" draggable="false">`,
  ),
].join('');

const HINTS: Record<InputProfile, string> = {
  desktop:
    '键盘：数字键输入 · Enter 提交 · Backspace 退格 · G 图鉴　手柄：A 输入 · B 提交 · X 退格 · RB 图鉴 · Select 设置 · Start 重开',
  tv: '遥控器：方向键选数字 · OK 输入 · 长按 OK 提交 · 返回退格 · 长按返回打开设置',
};

const START_HINTS: Record<InputProfile, string> = {
  desktop:
    '键盘：数字输入 · Enter 提交 · Backspace 清除 · G 打开图鉴<br>也可以直接点击下方按钮',
  tv: '遥控器：方向键选择按钮 · OK 确认<br>长按返回键可以打开设置',
};

const PAD_HINT: Record<InputProfile, string> = {
  desktop: '手柄：A 输入 · B 提交 · X 退格 · RB 图鉴 · Select 设置 · Start 重开',
  tv: '遥控器：OK 输入 · 长按 OK 提交 · 返回退格',
};

export function gameMarkup(profile: InputProfile): string {
  return `
<main class="game" id="game">
  <header class="hud">
    <div class="hud-group">
      <div class="stat"><span class="ico">⭐</span><span class="lb">积分</span><b id="score">0</b></div>
      <div class="stat best"><span class="ico">👑</span><span class="lb">最高</span><b id="best">0</b></div>
    </div>
    <div class="combo" id="combo">🔥 连击 ×1</div>
    <div class="hud-group">
      <button class="btn-collection" id="collectionBtn" type="button">图鉴</button>
      <button class="btn-settings" id="settingsBtn" type="button">设置</button>
      <button class="btn-restart" id="startBtn" type="button">↻ 重开</button>
    </div>
  </header>

  <div class="timer">
    <span class="ico">🍽️</span>
    <div class="timer-bar" id="timerBar"><div class="timer-fill" id="timerFill"></div></div>
    <span class="timer-num" id="timerNum">60s</span>
  </div>

  <div class="qboard">
    <span class="qtag">🐵 算一算</span>
    <div class="q" id="q">1 + 1 = ?</div>
  </div>

  <section class="arena">
    <div class="answer" id="ans">
      <span class="dbox">?</span>
      <span class="dbox"></span>
    </div>

    <div class="ground">
      <div class="monkey-area">
        <div class="bob">
          <div class="m-face" id="mFace">${MONKEY_LAYERS}</div>
        </div>
        <div class="m-shadow"></div>
        <div class="stick" id="stick">🏏</div>
        <div class="m-msg" id="mMsg">+10分</div>
      </div>

      <div class="foods" id="foods"></div>

      <div class="meter-col">
        <div class="slots" id="slots">
          <span class="slot core filled"></span>
          <span class="slot core filled"></span>
          <span class="slot extra"></span>
          <span class="slot extra"></span>
          <span class="slot extra"></span>
        </div>
        <div class="meter-cap">答对 +1 圈 · 集满 5 圈开饭</div>
      </div>
    </div>
  </section>

  <div class="keypad" id="pad"></div>

  <div class="hint">${HINTS[profile]}</div>
</main>`;
}

export function rewardMarkup(): string {
  return `
<div class="reward-fx" id="rewardFx">
  <div class="reward-stage">
    <div class="reward-icon">
      <span class="reward-rays"></span>
      <span class="reward-ring"></span>
      <span class="reward-emoji" id="rewardEmoji">🍌</span>
    </div>
    <div class="reward-title" id="rewardTitle">获得香蕉！</div>
    <div class="reward-sub" id="rewardSub">集满五个圈</div>
  </div>
</div>`;
}

export function startMarkup(profile: InputProfile): string {
  return `
<div class="start-overlay" id="startOverlay">
  <div class="start-monkey">🐵</div>
  <div class="start-title">小猴<span class="hl">学堂</span></div>
  <div class="start-sub">答对题目，喂饱小猴子！</div>
  <div class="start-chips">
    <span>⏱️ 限时答题</span>
    <span>🔥 连击加分</span>
    <span>🍌 集圈换食物</span>
    <span>🎮 ${PAD_HINT[profile]}</span>
  </div>
  <div class="start-actions">
    <button class="play-btn" id="playBtn" type="button">开始游戏 ▶</button>
    <button class="start-collection" id="startCollectionBtn" type="button">📖 食物图鉴</button>
  </div>
  <div class="start-hint">${START_HINTS[profile]}</div>
  <button class="start-exit" id="startExitBtn" type="button" hidden>退出游戏</button>
</div>`;
}

export function settingsMarkup(profile: InputProfile): string {
  return `
<div class="settings-page" id="settingsPage">
  <div class="settings-card">
    <div class="settings-head">
      <h2>设置</h2>
      <button class="close-settings" id="closeSettings" type="button">返回游戏</button>
    </div>
    <div class="set-list">
      <div class="set-item">
        <span class="set-label">难度（答题时限）</span>
        <div class="diff" id="diff">
          <button data-diff="easy" type="button">简单 90s</button>
          <button data-diff="normal" class="on" type="button">普通 60s</button>
          <button data-diff="hard" type="button">困难 30s</button>
        </div>
      </div>
      <div class="set-item">
        <span class="set-label">加法难度</span>
        <div class="diff" id="addDiff">
          <button data-add="1" class="on" type="button">入门</button>
          <button data-add="2" type="button">进阶</button>
        </div>
        <span class="set-desc">入门：0~10 加 0~5 · 进阶：0~10 加 0~10</span>
      </div>
      <div class="set-item">
        <span class="set-label">减法</span>
        <div class="diff" id="subDiff">
          <button data-sub="0" class="on" type="button">关</button>
          <button data-sub="1" type="button">入门</button>
          <button data-sub="2" type="button">进阶</button>
        </div>
        <span class="set-desc">入门：0~10 减 0~5 · 进阶：0~10 减 0~10（结果不为负）</span>
      </div>
      <div class="set-item">
        <span class="set-label">音效</span>
        <label class="switch">
          <input type="checkbox" id="toggleSound" checked>
          <span class="track"></span>
        </label>
      </div>
      <div class="set-item">
        <span class="set-label">自动下一题</span>
        <label class="switch">
          <input type="checkbox" id="autoNext" checked>
          <span class="track"></span>
        </label>
      </div>
      <div class="set-item">
        <span class="set-label">清除记录</span>
        <button class="clear-records" id="clearRecordsBtn" type="button">清除</button>
        <span class="set-desc">清空最高分、图鉴解锁与获得次数，音量与难度等设置保留</span>
      </div>
      <div class="set-item">
        <span class="set-label">退出游戏</span>
        <button class="exit-game" id="exitGameBtn" type="button">退出</button>
        <span class="set-desc">退出后需重新启动游戏，最高分与图鉴会保留</span>
      </div>
    </div>
    <div class="settings-note">
      ${NOTE[profile]}
    </div>
    <div class="confirm-layer" id="clearConfirm" hidden>
      <div class="confirm-card">
        <div class="confirm-title">确定清除记录？</div>
        <div class="confirm-desc">
          最高分、图鉴解锁与各食物获得次数会全部清空，且无法恢复<br>
          音量、难度等设置不受影响
        </div>
        <div class="confirm-actions">
          <button class="confirm-btn" id="clearCancel" type="button">取消</button>
          <button class="confirm-btn danger" id="clearOk" type="button">确定清除</button>
        </div>
      </div>
    </div>
  </div>
</div>`;
}

/** 食物图鉴：独立页，26 种一次排下 */
export function collectionMarkup(): string {
  return `
<div class="settings-page collection-page" id="collectionPage">
  <div class="settings-card collection-card">
    <div class="settings-head">
      <h2>食物图鉴 <span class="col-count" id="colCount">0/${FOOD_POOL.length}</span></h2>
      <button class="close-settings" id="closeCollection" type="button">返回</button>
    </div>
    <div class="col-grid" id="colGrid"></div>
    <div class="settings-note">
      获得过的食物会永久记录，被扣掉或被抢走都不会丢失，获得次数只增不减<br>
      🌟 稀有食物带金色边框，出现时额外 +30 分<br>
      返回：手柄 B · 键盘 Esc · 遥控器返回键
    </div>
  </div>
</div>`;
}

const NOTE: Record<InputProfile, string> = {
  desktop: `键盘：数字键输入 · Enter 提交 · Backspace 退格 · G 图鉴<br>
      手柄：A 输入 · B 提交 · X 退格 · RB 图鉴 · Select 设置 · Start 重开<br>
      设置页：方向键 选择/调整 · A 切换 · B 或 Select 返回`,
  tv: `遥控器：方向键 选择/调整 · OK 切换 · 返回 回到游戏<br>
      设置页：上下 选择项 · 左右 调整 · 长按返回 回到游戏`,
};

export function buildKeypad(container: HTMLElement): HTMLButtonElement[] {
  container.innerHTML = '';
  const keys: HTMLButtonElement[] = [];
  for (const row of KEYPAD_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'krow';
    for (const key of row) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'key focus' + (key === '0' ? ' wide' : '');
      button.textContent = key;
      button.dataset.k = key;
      rowEl.appendChild(button);
      keys.push(button);
    }
    container.appendChild(rowEl);
  }
  return keys;
}
