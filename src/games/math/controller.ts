import { KEYPAD_KEYS } from './core/keypad';
import type { GameEvent } from './core/events';
import { GameSession } from './core/session';
import { moveMenuFocus, sanitizeSettings, type SettingItem } from './core/settings';
import type { Difficulty, AddLevel, SubMode } from './core/types';
import { GameView, type GameViewCallbacks } from './render/game-view';
import { startGameLoop } from '@/shared/core/loop';
import { isEmbedded, requestExit } from '@/shared/platform/shell';
import { toggleFullscreen } from '@/shared/platform/fullscreen';
import type { GameAction } from '@/shared/platform/input';
import type { GameHost, GameInstance } from '@/shared/shell/types';

/**
 * 数学玩法的装配层：把本游戏的 core（纯逻辑）、render（渲染）接到公共外壳上。
 * 这里只做「动作 → 会话方法」和「会话事件 → 视图」的转译，不写玩法规则。
 */
export function mountMathGame(host: GameHost): GameInstance {
  const { audio, storage } = host;
  const session = new GameSession({
    best: storage.readNumber('Best'),
    collection: storage.readJson<number[]>('Collection', []),
    foodCounts: storage.readJson<number[]>('FoodCounts', []),
    // 设置同样落盘：难度 / 加法档 / 减法档 / 音效 / 自动下一题都跨进程保留
    settings: sanitizeSettings(storage.readJson<unknown>('Settings', null)),
  });
  audio.setEnabled(session.state.settings.sound);

  let savedBest = session.state.best;
  let exitArmed = false;
  let exitTimer = 0;
  let view!: GameView;

  const now = () => performance.now();

  // ==================== 设置同步 ====================

  const syncSettingsUi = () => view.settings.sync(session.state.settings);

  const setSound = (on: boolean) => {
    session.setSound(on);
    audio.setEnabled(on);
    syncSettingsUi();
  };

  const setAutoNext = (on: boolean) => {
    session.setAutoNext(on);
    syncSettingsUi();
  };

  // ==================== 流程 ====================

  const startGame = () => {
    session.start(now());
    pump();
  };

  const restartGame = () => {
    view.cancelReward();
    view.settings.hide();
    session.restart(now());
    pump();
  };

  const openSettings = () => {
    session.openSettings(now());
    pump();
  };
  const closeSettings = () => {
    session.closeSettings(now());
    pump();
  };

  /** 图鉴独立页：对局中 / 开场页都能打开，关闭后回到原来的画面 */
  const openCollection = () => {
    if (session.state.collectionOpen) return;
    session.openCollection(now());
    pump();
  };

  const closeCollection = () => {
    if (!session.state.collectionOpen) return;
    session.closeCollection(now());
    resetExitArm();
    pump();
  };

  /** 清除最高分 / 图鉴 / 次数：设置项保留，清完回到开场页 */
  const clearRecords = () => {
    view.settings.cancelConfirm();
    session.clearRecords(now());
    pump();
    // 存档按键名前缀删除，只影响本游戏的 Best / Collection / FoodCounts
    storage.remove('Best');
    storage.remove('Collection');
    storage.remove('FoodCounts');
    savedBest = 0;
    view.start.show();
  };

  const resetExitArm = () => {
    exitArmed = false;
    window.clearTimeout(exitTimer);
    view.setExitArmed(false);
  };

  /** 两段确认：第一次点亮确认态，3 秒内再按一次才真正退出，避免误触 */
  const requestExitGame = () => {
    if (!exitArmed) {
      exitArmed = true;
      view.setExitArmed(true);
      window.clearTimeout(exitTimer);
      exitTimer = window.setTimeout(resetExitArm, 3000);
      return;
    }
    resetExitArm();
    if (requestExit() === 'browser') view.notify('请关闭浏览器标签页退出', 2000);
  };

  const adjustSetting = (dir: number) => {
    const item: SettingItem = view.settings.settingAtFocus;
    switch (item) {
      case 'difficulty':
        session.cycleDifficulty(dir, now());
        break;
      case 'addLevel':
        session.toggleAddLevel(now());
        break;
      case 'subMode':
        session.cycleSubMode(dir, now());
        break;
      case 'sound':
        setSound(!session.state.settings.sound);
        break;
      case 'autoNext':
        setAutoNext(!session.state.settings.autoNext);
        break;
      case 'exit':
        requestExitGame();
        return;
      case 'clearRecords':
        view.settings.openConfirm();
        audio.play('click');
        return;
    }
    audio.play('click');
    syncSettingsUi();
    pump();
  };

  // ==================== 视图装配 ====================

  const callbacks: GameViewCallbacks = {
    onPlay: startGame,
    onExit: requestExitGame,
    onRestart: restartGame,
    onOpenSettings: () => openSettings(),
    onOpenCollection: openCollection,
    onCloseCollection: closeCollection,
    onKeypadPress: (index) => {
      session.setFocus(index);
      session.pressDigit(KEYPAD_KEYS[index], now());
      pump();
    },
    onRewardDone: () => {
      session.finishReward(now());
      pump();
    },
    playSound: (name) => audio.play(name),
    settings: {
      onClose: closeSettings,
      onDifficulty: (difficulty: Difficulty) => {
        session.setDifficulty(difficulty, now());
        syncSettingsUi();
        pump();
      },
      onAddLevel: (level: AddLevel) => {
        session.setAddLevel(level, now());
        syncSettingsUi();
        pump();
      },
      onSubMode: (mode: SubMode) => {
        session.setSubMode(mode, now());
        syncSettingsUi();
        pump();
      },
      onSoundChange: setSound,
      onAutoNextChange: setAutoNext,
      onClearRecords: clearRecords,
      onExit: requestExitGame,
    },
  };

  view = new GameView(host.root, host.profile, callbacks);
  view.start.setExitVisible(isEmbedded());

  // ==================== core 事件 → 视图 / 持久化 ====================

  function sideEffect(event: GameEvent): void {
    switch (event.type) {
      case 'score':
        if (event.best !== savedBest) {
          savedBest = event.best;
          storage.writeNumber('Best', savedBest);
        }
        break;
      case 'collection':
        storage.writeJson('Collection', event.collection);
        storage.writeJson('FoodCounts', event.counts);
        break;
      case 'settings':
        storage.writeJson('Settings', event.settings);
        break;
      case 'settings:open':
        view.settings.show();
        syncSettingsUi();
        break;
      case 'settings:close':
        view.settings.hide();
        resetExitArm();
        break;
      case 'collection:open':
        view.collection.show();
        view.collection.render(session.state.collection, session.state.foodCounts);
        break;
      case 'collection:close':
        view.collection.hide();
        break;
      default:
        break;
    }
  }

  function pump(): void {
    const events = session.drain();
    if (events.length === 0) return;
    view.apply(events);
    for (const event of events) sideEffect(event);
  }

  // ==================== 输入分发 ====================

  function handleSettingsAction(action: GameAction): void {
    // 清除记录的二次确认：方向键切换，A 确认 / B·返回 取消
    if (view.settings.confirmOpen) {
      switch (action.name) {
        case 'nav.left':
        case 'nav.up':
        case 'nav.right':
        case 'nav.down':
          if (action.repeat) return;
          view.settings.moveConfirm(
            action.name === 'nav.left' || action.name === 'nav.up' ? 'cancel' : 'ok',
          );
          audio.play('click');
          return;
        case 'confirm':
          if (action.hold || action.repeat) return;
          view.settings.activateConfirm();
          return;
        case 'submit':
        case 'back':
        case 'delete':
          view.settings.cancelConfirm();
          audio.play('click');
          return;
        default:
          return;
      }
    }

    switch (action.name) {
      case 'back':
      case 'delete':
      case 'submit':
        closeSettings();
        return;
      case 'nav.up':
      case 'nav.down':
        view.settings.setFocus(moveMenuFocus(view.settings.focusIndex, action.name === 'nav.up' ? -1 : 1));
        audio.play('click');
        return;
      case 'nav.left':
      case 'nav.right':
        // 设置页左右不连发，避免长按快速跳过档位
        if (action.repeat) return;
        adjustSetting(action.name === 'nav.right' ? 1 : -1);
        return;
      case 'confirm':
        if (!action.repeat) adjustSetting(1);
        return;
      default:
        return;
    }
  }

  /** 图鉴页：手柄 B / 键盘 Esc / 遥控器返回键关闭 */
  function handleCollectionAction(action: GameAction): void {
    switch (action.name) {
      case 'back':
      case 'delete':
        closeCollection();
        return;
      case 'submit':
        // 遥控器长按 OK 会补一个 hold 版 submit，别让它把刚打开的图鉴关掉
        if (action.hold) return;
        closeCollection();
        return;
      default:
        return;
    }
  }

  function dispatch(action: GameAction): void {
    const state = session.state;

    if (state.settingsOpen) {
      handleSettingsAction(action);
      pump();
      return;
    }

    if (state.collectionOpen) {
      handleCollectionAction(action);
      pump();
      return;
    }

    // 全屏奖励：确认键可跳过（飞行开始前的防误触在奖励视图里处理）
    if (view.rewardActive) {
      if (action.name === 'confirm' || action.name === 'submit' || action.name === 'back' || action.name === 'delete') {
        view.skipReward();
      }
      return;
    }

    if (!state.started) {
      switch (action.name) {
        case 'nav.up':
        case 'nav.down':
        case 'nav.left':
        case 'nav.right':
          if (action.repeat) return;
          view.start.moveFocus(action.name.slice(4) as 'up' | 'down' | 'left' | 'right');
          audio.play('click');
          return;
        case 'confirm':
          // 遥控器 OK：激活当前聚焦的按钮（开始游戏 / 图鉴）
          if (!action.repeat) view.start.activate();
          return;
        case 'openCollection':
          openCollection();
          return;
        case 'submit':
          // 长按 OK 补发的 submit 不当作「开始游戏」，避免刚清完记录就直接开局
          if (action.hold) return;
          startGame();
          return;
        case 'restart':
          startGame();
          return;
        case 'back':
          requestExitGame();
          return;
        default:
          return;
      }
    }

    switch (action.name) {
      case 'digit':
        if (!action.digit) return;
        session.focusDigit(action.digit);
        session.pressDigit(action.digit, now());
        break;
      case 'nav.up':
      case 'nav.down':
      case 'nav.left':
      case 'nav.right':
        session.moveFocus(action.name.slice(4) as 'up' | 'down' | 'left' | 'right');
        audio.play('click');
        break;
      case 'confirm':
        // 手柄 A / 遥控器 OK：输入当前聚焦的数字
        session.pressDigit(session.focusedDigit, now());
        break;
      case 'submit':
        session.submit(now());
        break;
      case 'delete':
        session.backspace();
        break;
      case 'back':
        openSettings();
        break;
      case 'restart':
        restartGame();
        return;
      case 'openSettings':
        openSettings();
        return;
      case 'openCollection':
        openCollection();
        return;
      case 'toggleSubtraction':
        session.cycleSubMode(1, now());
        break;
      case 'toggleSound':
        setSound(!session.state.settings.sound);
        break;
      case 'fullscreen':
        void toggleFullscreen();
        return;
      default:
        return;
    }
    pump();
  }

  // ==================== 启动 ====================

  const offAction = host.onAction(dispatch);
  const offGamepad = host.onGamepadConnected(() =>
    view.notify('🎮 手柄已连接：A 输入 · B 提交 · X 退格 · RB 图鉴 · Select 设置 · Start 重开', 2400),
  );

  // 倒计时 UI 不需要 60fps：限频到 10Hz，避免每帧写 DOM/样式拖慢电视端
  let lastTimerPaint = -1;
  const loop = startGameLoop((timestamp) => {
    session.update(timestamp);
    pump();
    if (lastTimerPaint < 0 || timestamp - lastTimerPaint >= 100) {
      lastTimerPaint = timestamp;
      const state = session.state;
      view.renderTimer(state.timeRemaining, state.timeLimit);
    }
  });

  // Android 壳的原生返回键不经过 keydown，由壳调用这里：
  // 能退一步就退一步（关弹层 / 退格 / 跳过奖励），返回 false 才允许关闭 App
  if (host.profile === 'tv') {
    window.__tvBack = () => {
      const state = session.state;
      if (state.settingsOpen) {
        closeSettings();
        return true;
      }
      if (state.collectionOpen) {
        closeCollection();
        return true;
      }
      if (view.rewardActive) {
        view.skipReward();
        return true;
      }
      if (state.started && state.input !== '') {
        session.backspace();
        pump();
        return true;
      }
      return false;
    };
  }

  return {
    unmount: () => {
      loop.stop();
      offAction();
      offGamepad();
      window.clearTimeout(exitTimer);
      if (host.profile === 'tv') delete window.__tvBack;
      // 离开前把定时器与 DOM 一并清理，避免残留回调继续改已移除的节点
      view.destroy();
      // 兼容 Chromium 66：replaceChildren 需 Chrome 86，用 textContent 清空子节点
      host.root.textContent = '';
    },
  };
}
