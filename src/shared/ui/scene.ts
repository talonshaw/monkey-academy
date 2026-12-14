/** 公共背景场景：天空 / 太阳 / 云 / 山 / 草地，所有小游戏共用 */
export function sceneMarkup(): string {
  return `
<div class="scene">
  <div class="sky"></div>
  <div class="sun"></div>
  <span class="cloud c1"></span>
  <span class="cloud c2"></span>
  <span class="cloud c3"></span>
  <div class="hill l"></div>
  <div class="hill r"></div>
  <div class="grass"></div>
</div>`;
}
