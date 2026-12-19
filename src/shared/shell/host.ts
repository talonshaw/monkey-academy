import { SoundPlayer } from '../platform/audio';
import type { GameAction } from '../platform/input';
import { setupInput, type InputProfile } from '../platform/input';
import { createStorage } from '../platform/storage';
import { initStage } from '../ui/stage';
import type { GameDefinition, GameHost } from './types';

/**
 * 公共外壳：舞台缩放、输入接入、音效、存档都在这里初始化，
 * 小游戏只通过 GameHost 使用这些能力。
 *
 * profile 可由壳显式指定（Android 壳启动时带 ?profile=tv），
 * 避免依赖电视 UA 里是否写了 Android TV 字样。
 */
export function createHost(
  root: HTMLElement,
  game: GameDefinition,
  profile?: InputProfile,
): { host: GameHost; dispose: () => void } {
  initStage();

  const audio = new SoundPlayer();
  const storage = createStorage(game.storagePrefix);
  const handlers = new Set<(action: GameAction) => void>();
  const padHandlers = new Set<() => void>();

  const input = setupInput({
    profile,
    onAction: (action) => {
      audio.unlock();
      handlers.forEach((handler) => handler(action));
    },
    onGamepadConnected: () => padHandlers.forEach((handler) => handler()),
  });

  // TV 轻量样式入口：关掉持续动画/滤镜、减少特效，桌面端保持完整表现
  root.classList.toggle('tv', input.profile === 'tv');

  const unlockAudio = () => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  const host: GameHost = {
    root,
    profile: input.profile,
    audio,
    storage,
    onAction(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    onGamepadConnected(handler) {
      padHandlers.add(handler);
      return () => padHandlers.delete(handler);
    },
  };

  return {
    host,
    dispose: () => {
      input.dispose();
      handlers.clear();
      padHandlers.clear();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    },
  };
}
