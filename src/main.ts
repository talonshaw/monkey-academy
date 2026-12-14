import './shared/styles/base.css';
import { resolveGame } from './games/registry';
import { createHost } from './shared/shell/host';
import { profileFromParam } from './shared/platform/input';
import { mountKeyProbeIfRequested } from './shared/platform/debug/key-probe';

const stage = document.getElementById('stage');
if (!stage) throw new Error('缺少 #stage 容器');

const params = new URLSearchParams(location.search);

// 壳可用 ?profile=tv 强制电视按键映射，不依赖 UA 猜测
const profile = profileFromParam(params.get('profile')) ?? undefined;

// ?keys=1：只挂按键探针，不启动游戏（电视遥控器键值只能在真机上读一次）
if (!mountKeyProbeIfRequested(params, profile)) {
  // 支持 ?game=math 或 #math 指定小游戏，默认第一个
  const game = resolveGame(params.get('game') ?? location.hash.replace(/^#\/?/, ''));
  const { host } = createHost(stage, game, profile);
  game.mount(host);
}
