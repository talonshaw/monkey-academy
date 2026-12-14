import type { GameStorage } from '../platform/storage';
import type { GameAction, InputProfile } from '../platform/input';
import type { SoundPlayer } from '../platform/audio';

/** 游戏拿到手的运行环境：舞台、输入、音效、存档全部由 shell 提供 */
export interface GameHost {
  /** 舞台根节点（1920×1080 逻辑分辨率） */
  readonly root: HTMLElement;
  readonly profile: InputProfile;
  readonly audio: SoundPlayer;
  /** 已按游戏命名空间隔离的存档 */
  readonly storage: GameStorage;
  /** 订阅统一动作流，返回取消订阅函数 */
  onAction(handler: (action: GameAction) => void): () => void;
  /** 手柄接入提示（做 UI 提示用），返回取消订阅函数 */
  onGamepadConnected(handler: () => void): () => void;
}

export interface GameInstance {
  unmount: () => void;
}

/** 每个小游戏对外暴露的定义，注册表据此挂载 */
export interface GameDefinition {
  id: string;
  /** 注册表 / 未来的游戏选择页用的名字 */
  name: string;
  /** 存档前缀，例如 math → mathBest */
  storagePrefix: string;
  mount: (host: GameHost) => GameInstance;
}
