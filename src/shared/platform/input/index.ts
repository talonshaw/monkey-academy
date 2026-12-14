import type { GameAction } from './actions';
import { createGamepadInput } from './gamepad';
import { createKeyboardInput } from './keyboard';
import { detectProfile, type InputProfile } from './keymap';

export type { ActionName, GameAction } from './actions';
export { detectProfile, profileFromParam, type InputProfile } from './keymap';

export interface InputOptions {
  onAction: (action: GameAction) => void;
  onGamepadConnected?: () => void;
  profile?: InputProfile;
}

export interface InputHandle {
  profile: InputProfile;
  dispose: () => void;
}

/** 三端输入统一入口：所有来源都归一到 GameAction */
export function setupInput({ onAction, onGamepadConnected, profile }: InputOptions): InputHandle {
  const resolved = profile ?? detectProfile();
  const disposeKeyboard = createKeyboardInput(resolved, onAction);
  const disposeGamepad = createGamepadInput({ emit: onAction, onConnected: onGamepadConnected });
  return {
    profile: resolved,
    dispose: () => {
      disposeKeyboard();
      disposeGamepad();
    },
  };
}
