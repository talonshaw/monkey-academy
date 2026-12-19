import { detectShell } from '../shell';
import { detectProfile, mapKey } from '../input/keymap';
import type { InputProfile } from '../input/keymap';

/**
 * 按键探针（?keys=1）。
 *
 * 电视遥控器的键值在浏览器里无法模拟，只能在真机上读一次。
 * 这个页面把收到的 key / code / keyCode / 长按、以及映射结果实时打在屏幕上，
 * 用它替代「改一次代码、打一次包装到电视上看」的盲调。
 */
function chromiumVersion(ua: string): string {
  const m = /Chrome\/([\d.]+)/.exec(ua);
  if (m) return m[1];
  const wv = /wv\)/.test(ua);
  return wv ? '未知（wv 内核）' : '非 Chromium';
}

/**
 * 按键探针样式。
 * 兼容基线 Chromium 66：定位不用 inset（Chrome 87），flex 子项间距不用 gap（Chrome 84），
 * 改用 top/right/bottom/left 与相邻兄弟 margin —— 探针本身也要能在老电视上打开。
 */
const PROBE_CSS = `
.kp{
  position:fixed;z-index:9999;top:0;right:0;bottom:0;left:0;
  background:rgba(6,18,32,.96);color:#e8f4ff;
  font:18px/1.5 ui-monospace,Consolas,monospace;
  padding:32px 40px;overflow:auto;
}
.kp h1{margin:0 0 18px;font-size:26px;color:#ffe14d;}
.kp table{border-collapse:collapse;margin-bottom:22px;font-size:18px;}
.kp td{padding:5px 18px 5px 0;vertical-align:top;}
.kp td:first-child{color:#7fd8ff;white-space:nowrap;}
.kp .ok{color:#2fd27b;font-weight:700;}
.kp .no{color:#ff6b6b;font-weight:700;}
.kp .hits{margin-top:6px;}
.kp .hit{
  display:flex;flex-wrap:wrap;align-items:baseline;
  padding:9px 14px;margin-bottom:7px;border-radius:10px;
  background:rgba(255,255,255,.07);border-left:4px solid #7fd8ff;
}
.kp .hit > * + *{margin-left:18px;}
.kp .hit b{color:#ffe14d;font-size:20px;}
.kp .hit.miss{border-left-color:#ff6b6b;opacity:.75;}
.kp .hit.hold{border-left-color:#ff9a3d;}
.kp .k{color:#a8d8f2;}
.kp .tip{margin-top:18px;font-size:15px;color:#8fb6cc;}
/* 电视观看距离 2~3 米，整页放大，保证坐沙发上能看清 */
.kp-tv{font-size:28px;padding:48px 64px;}
.kp-tv h1{font-size:42px;}
.kp-tv table{font-size:28px;}
.kp-tv td{padding:9px 28px 9px 0;}
.kp-tv .hit{padding:14px 20px;margin-bottom:12px;}
.kp-tv .hit b{font-size:32px;}
.kp-tv .tip{font-size:22px;}
.kp-tv table td:last-child{font-size:18px;}
`;

interface ProbeHit {
  key: string;
  code: string;
  keyCode: number;
  repeat: boolean;
  mapped: string;
  digit?: string;
  hold?: string;
}

function render(profile: InputProfile): void {
  const ua = navigator.userAgent;
  const shell = detectShell();
  const support = (prop: string, value: string): string =>
    CSS.supports(prop, value)
      ? '<span class="ok">支持</span>'
      : '<span class="no">不支持</span>';
  const selectorSupport = (selector: string): string =>
    CSS.supports(`selector(${selector})`)
      ? '<span class="ok">支持</span>'
      : '<span class="no">不支持</span>';

  const root = document.createElement('div');
  root.className = profile === 'tv' ? 'kp kp-tv' : 'kp';
  root.innerHTML = `
    <style>${PROBE_CSS}</style>
    <h1>按键探针 · 遥控器键值</h1>
    <table>
      <tr><td>UA 档案</td><td>${profile === 'tv' ? 'tv（电视）' : 'desktop（桌面）'}</td></tr>
      <tr><td>壳</td><td>${shell}</td></tr>
      <tr><td>Chromium 版本</td><td>${chromiumVersion(ua)}</td></tr>
      <tr><td>flex gap</td><td>${support('gap', '1px')}</td></tr>
      <tr><td>inset</td><td>${support('inset', '0')}</td></tr>
      <tr><td>conic-gradient</td><td>${support('background', 'conic-gradient(red,blue)')}</td></tr>
      <tr><td>:has()</td><td>${selectorSupport(':has(*)')}</td></tr>
      <tr><td>UA</td><td style="font-size:13px;word-break:break-all;">${ua}</td></tr>
    </table>
    <div class="hits" id="kpHits"></div>
    <div class="tip">按遥控器方向键 / OK / 返回，观察每行记录的 key 与 keyCode；<br>
      长按 OK 或返回超过 450ms 会出现 hold 记录。把这张表拍下来即可确定映射。</div>
  `;
  document.body.appendChild(root);

  const hits = root.querySelector<HTMLElement>('#kpHits')!;
  const rows: ProbeHit[] = [];

  const push = (hit: ProbeHit) => {
    rows.unshift(hit);
    if (rows.length > 12) rows.pop();
    hits.innerHTML = rows
      .map((h) => {
        const cls = h.mapped === '—' ? 'hit miss' : h.hold ? 'hit hold' : 'hit';
        const digit = h.digit ? ` digit=${h.digit}` : '';
        const hold = h.hold ? ` hold→${h.hold}` : '';
        return `<div class="${cls}">
          <b>${h.key || '(空)'}</b>
          <span class="k">code=${h.code || '—'}</span>
          <span class="k">keyCode=${h.keyCode}</span>
          ${h.repeat ? '<span class="k">repeat</span>' : ''}
          <span class="k">→ ${h.mapped}${digit}${hold}</span>
        </div>`;
      })
      .join('');
  };

  window.addEventListener(
    'keydown',
    (e) => {
      const mapping = mapKey(e, profile);
      const hit: ProbeHit = {
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        repeat: e.repeat,
        mapped: mapping?.action ?? '—',
        digit: mapping?.digit,
        hold: mapping?.hold,
      };
      push(hit);
      // 探针页不跑游戏，直接吃掉默认行为，避免方向键滚动页面
      e.preventDefault();
    },
    { capture: true },
  );
}

/** 仅当 URL 带 ?keys=1 时启用，正常游戏不受影响 */
export function mountKeyProbeIfRequested(params: URLSearchParams, forced?: InputProfile): boolean {
  if (!params.has('keys')) return false;
  render(forced ?? detectProfile());
  return true;
}
