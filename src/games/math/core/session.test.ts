import { describe, expect, it } from 'vitest';
import { seededRng } from '@/shared/core/rng';
import { FOOD_POOL } from './foods';
import { GameSession } from './session';
import { DEFAULT_SETTINGS } from './settings';
import type { SessionInit } from './session';

function createSession(init: SessionInit = {}) {
  const session = new GameSession({ rng: seededRng(42), ...init });
  let clock = 0;

  const drain = () => session.drain();

  const advance = (ms: number) => {
    clock += ms;
    session.update(clock);
  };

  const start = () => {
    session.start(clock);
    drain();
  };

  /** 输入答案；两位会自动提交，一位需要显式提交 */
  const answer = (value?: string) => {
    const text = value ?? String(session.state.question.answer);
    for (const ch of text) session.pressDigit(ch, clock);
    if (text.length === 1) session.submit(clock);
  };

  return { session, drain, advance, start, answer, now: () => clock };
}

describe('对局：答对', () => {
  it('加分、填一个圈、连击 +1，并在锁定结束后出下一题', () => {
    const { session, start, answer, advance, drain } = createSession();
    start();
    const first = session.state.question;

    answer();

    expect(session.state.combo).toBe(1);
    expect(session.state.slots).toBe(3);
    expect(session.state.score).toBe(10);
    expect(session.state.solved).toBe(true);
    expect(session.state.locked).toBe(true);
    expect(drain().some((e) => e.type === 'answer:correct')).toBe(true);

    advance(700);
    expect(session.state.locked).toBe(false);
    expect(session.state.question.key).not.toBe(first.key);
  });

  it('答对会更新并保存最高分，只庆祝一次新纪录', () => {
    const { session, start, answer } = createSession({ best: 5 });
    start();
    answer();
    expect(session.state.best).toBe(10);
    expect(session.state.newRecord).toBe(true);

    const events = session.drain();
    expect(events.filter((e) => e.type === 'celebrate' && e.kind === 'record')).toHaveLength(1);
  });

  it('关闭自动下一题后停在当前题，提交键继续', () => {
    const { session, start, answer, advance, now } = createSession();
    session.setAutoNext(false);
    start();
    const first = session.state.question;

    answer();
    advance(1);
    expect(session.state.locked).toBe(false);
    expect(session.state.solved).toBe(true);

    session.submit(now());
    expect(session.state.question.key).not.toBe(first.key);
  });
});

describe('对局：答错', () => {
  it('扣一个圈、连击清零、锁输入后解锁并重新计时', () => {
    const { session, start, answer, advance } = createSession();
    start();

    answer('99');
    expect(session.state.combo).toBe(0);
    expect(session.state.slots).toBe(1);
    expect(session.state.locked).toBe(true);
    expect(session.state.input).toBe('99');

    advance(1100);
    expect(session.state.locked).toBe(false);
    expect(session.state.input).toBe('');
    expect(session.state.timeRemaining).toBeCloseTo(60, 0);
  });

  it('答错不会换题', () => {
    const { session, start, answer, advance } = createSession();
    start();
    const first = session.state.question;
    answer('99');
    advance(1100);
    expect(session.state.question.key).toBe(first.key);
  });
});

describe('对局：超时', () => {
  it('时间到扣一个圈，同一题重新开始倒计时', () => {
    const { session, start, advance, drain } = createSession();
    start();

    advance(60_001);
    expect(session.state.timeRemaining).toBe(0);
    expect(session.state.slots).toBe(1);
    expect(session.state.locked).toBe(true);
    expect(drain().some((e) => e.type === 'answer:timeout')).toBe(true);

    advance(1200);
    expect(session.state.locked).toBe(false);
    expect(session.state.timeRemaining).toBeCloseTo(60, 0);
  });

  it('圈扣光后饿晕：仍可作答，答对叫醒为期待', () => {
    const { session, start, advance, answer, drain } = createSession();
    start();
    advance(60_001);
    advance(1200);
    advance(60_001);

    expect(session.state.monkey).toBe('faint');
    expect(session.state.locked).toBe(false);
    expect(drain().some((e) => e.type === 'answer:timeout' && e.faint)).toBe(true);

    answer();
    expect(session.state.monkey).toBe('expectant');
    expect(session.state.slots).toBe(1);
  });
});

describe('对局：集圈奖励', () => {
  it('集满 5 圈进入全屏奖励，结束后食物落位并解锁图鉴', () => {
    const { session, start, answer, advance, drain, now } = createSession();
    start();

    answer();
    advance(700);
    answer();
    advance(700);
    answer();
    advance(400);

    const events = drain();
    const reward = events.find((e) => e.type === 'reward');
    expect(reward).toBeTruthy();
    expect(session.state.rewardActive).toBe(true);
    expect(session.state.slots).toBe(2);
    expect(session.state.foods).toHaveLength(0);

    session.finishReward(now());
    expect(session.state.rewardActive).toBe(false);
    expect(session.state.foods).toHaveLength(1);
    expect(session.state.monkey).toBe('normal');
    expect(session.state.collection).toHaveLength(1);
  });

  it('奖励发放累计获得次数：老存档无计数按 0，重复获得继续累加', () => {
    const { session, start, answer, advance, drain, now } = createSession({ collection: [3] });

    // 老存档只有解锁记录、没有次数：次数全 0，解锁状态不丢
    expect(session.state.collection).toEqual([3]);
    expect(session.state.foodCounts).toHaveLength(FOOD_POOL.length);
    expect(session.state.foodCounts.every((n) => n === 0)).toBe(true);

    start();
    const grant = () => {
      advance(700);
      answer();
      advance(700);
      answer();
      advance(700);
      answer();
      advance(400);
      const events = drain();
      const reward = events.find((e) => e.type === 'reward');
      const picked = events.find((e) => e.type === 'collection');
      if (reward?.type !== 'reward' || picked?.type !== 'collection') throw new Error('没有发放奖励');
      session.finishReward(now());
      return { index: reward.food.index, counts: picked.counts };
    };

    const first = grant();
    expect(first.counts[first.index]).toBe(1);
    expect(session.state.foodCounts[first.index]).toBe(1);
    expect(session.state.collection).toContain(first.index);

    grant();
    expect(session.state.foodCounts.reduce((sum, n) => sum + n, 0)).toBe(2);
  });

  it('奖励期间不换题，奖励结束后再补出新题', () => {
    const { session, start, answer, advance } = createSession();
    start();
    answer();
    advance(700);
    answer();
    advance(700);
    answer();
    advance(700);

    const pending = session.state.question.key;
    expect(session.state.rewardActive).toBe(true);
    advance(2000);
    expect(session.state.question.key).toBe(pending);
  });
});

describe('对局：设置', () => {
  it('打开设置暂停倒计时，关闭后按剩余时间继续', () => {
    const { session, start, advance, now } = createSession();
    start();
    advance(5000);

    session.openSettings(now());
    const remaining = session.state.timeRemaining;
    expect(remaining).toBeCloseTo(55, 5);

    advance(10_000);
    expect(session.state.timeRemaining).toBeCloseTo(remaining, 5);

    session.closeSettings(now());
    advance(1000);
    expect(session.state.timeRemaining).toBeCloseTo(remaining - 1, 5);
  });

  it('切换难度会按新时限重置当前题', () => {
    const { session, start, advance, now } = createSession();
    start();
    session.setDifficulty('hard', now());
    expect(session.state.timeLimit).toBe(30);
    advance(1000);
    expect(session.state.timeRemaining).toBeCloseTo(29, 1);
  });

  it('关闭减法时，当前是减法题会立刻换题', () => {
    const { session, start, advance, answer, now } = createSession();
    session.setSubMode(2, 0);
    start();
    let guard = 0;
    while (session.state.question.op !== '−' && guard++ < 200) {
      if (session.state.rewardActive) {
        session.finishReward(now());
        advance(1);
        continue;
      }
      answer();
      advance(800);
    }
    expect(session.state.question.op).toBe('−');
    session.setSubMode(0, now());
    expect(session.state.question.op).toBe('+');
  });
});

describe('对局：重开', () => {
  it('重开清零分数、连击与精力圈', () => {
    const { session, start, answer, advance, now } = createSession();
    start();
    answer();
    advance(700);
    answer();
    advance(700);
    expect(session.state.score).toBeGreaterThan(0);

    session.restart(now());

    expect(session.state.score).toBe(0);
    expect(session.state.combo).toBe(0);
    expect(session.state.slots).toBe(2);
    expect(session.state.foods).toHaveLength(0);
    expect(session.state.monkey).toBe('expectant');
  });
});

/**
 * 事件 → 音效键的映射断言：
 * core 只负责发出 sound 事件，platform/audio 按下发的键名合成音。
 * 键名一旦发漏（或改名时被顺手删掉），表现层不会报错、只是没声音，
 * 所以这里把每条主流程的音效键都钉死。
 */
describe('音效键映射（事件 → 音频层）', () => {
  /** 只取流程音效键；'click' 是按键反馈，不在本组断言范围 */
  const soundsOf = (events: ReturnType<GameSession['drain']>) =>
    events.flatMap((e) => (e.type === 'sound' ? [e.name] : [])).filter((name) => name !== 'click');

  it('开场：状态音（expectant）+ redraw', () => {
    const { session } = createSession();
    session.start(0);
    expect(soundsOf(session.drain())).toEqual(['expectant', 'redraw']);
  });

  it('答对：发出 ok（换成位图那次丢的就是这一条）', () => {
    const { start, answer, drain } = createSession();
    start();
    answer();
    expect(soundsOf(drain())).toEqual(['ok']);
  });

  it('答对恰逢连击里程碑：ok 之后还有 redraw', () => {
    const { start, answer, advance, drain } = createSession();
    start();
    for (let i = 0; i < 2; i++) {
      answer();
      advance(700);
      drain();
    }
    answer();
    const sounds = soundsOf(drain());
    expect(sounds.filter((name) => name === 'ok')).toHaveLength(1);
    expect(sounds).toContain('redraw');
  });

  it('答错：bad + lose', () => {
    const { start, answer, drain } = createSession();
    start();
    answer('99');
    expect(soundsOf(drain())).toEqual(['bad', 'lose']);
  });

  it('超时：lose', () => {
    const { start, advance, drain } = createSession();
    start();
    advance(60_001);
    expect(soundsOf(drain())).toContain('lose');
  });
});

describe('图鉴覆盖页', () => {  it('对局中打开暂停倒计时，关闭后继续，且打开期间不换题', () => {
    const { session, start, advance, now, drain } = createSession();
    start();
    advance(5000);
    const before = session.state.timeRemaining;

    session.openCollection(now());
    expect(session.state.collectionOpen).toBe(true);
    advance(4000); // 倒计时被挂起
    expect(session.state.timeRemaining).toBeCloseTo(before, 5);
    expect(drain().some((e) => e.type === 'round:start')).toBe(false);

    session.closeCollection(now());
    expect(session.state.collectionOpen).toBe(false);
    advance(1000);
    expect(session.state.timeRemaining).toBeLessThan(before);
  });

  it('开场页（未开始）也能打开，关闭后不报错', () => {
    const { session, now } = createSession();
    session.openCollection(now());
    expect(session.state.collectionOpen).toBe(true);
    session.closeCollection(now());
    expect(session.state.collectionOpen).toBe(false);
    expect(session.state.started).toBe(false);
  });

  it('设置页与图鉴互斥，奖励进行中不打开图鉴', () => {
    const { session, start, now } = createSession();
    start();
    session.openSettings(now());
    session.openCollection(now());
    expect(session.state.collectionOpen).toBe(false);
    session.closeSettings(now());

    session.openCollection(now());
    session.openSettings(now());
    expect(session.state.settingsOpen).toBe(false);
  });
});

describe('清除记录', () => {
  it('最高分 / 图鉴 / 次数归零，设置项保留，并回到开场页', () => {
    const { session, start, answer, advance, now, drain } = createSession({ best: 500 });
    session.setDifficulty('hard', now());
    session.setAddLevel(2, now());
    start();
    // 答对三题填满圈 → 拿到食物，形成解锁与次数
    answer();
    advance(800);
    answer();
    advance(800);
    answer();
    advance(800);
    if (session.state.rewardActive) session.finishReward(now());
    expect(session.state.collection.length).toBeGreaterThan(0);
    expect(session.state.score).toBeGreaterThan(0);
    session.setAutoNext(false);
    drain();

    session.clearRecords(now());

    expect(session.state.best).toBe(0);
    expect(session.state.score).toBe(0);
    expect(session.state.slots).toBe(2);
    expect(session.state.foods).toEqual([]);
    expect(session.state.combo).toBe(0);
    expect(session.state.collection).toEqual([]);
    expect(session.state.foodCounts.every((n) => n === 0)).toBe(true);
    expect(session.state.started).toBe(false); // 回到开场页
    expect(session.state.settingsOpen).toBe(false);

    // 设置项不受影响
    expect(session.state.settings.difficulty).toBe('hard');
    expect(session.state.settings.addLevel).toBe(2);
    expect(session.state.settings.autoNext).toBe(false);

    const events = drain();
    expect(events).toContainEqual({ type: 'score', score: 0, best: 0 });
    expect(events).toContainEqual({ type: 'collection', collection: [], counts: session.state.foodCounts });
  });

  it('清完可以直接重新开始，分数与图鉴从零累计', () => {
    const { session, start, answer, advance, now, drain } = createSession({ best: 300 });
    start();
    answer();
    advance(800);
    session.clearRecords(now());
    drain();

    session.start(now());
    answer();
    expect(session.state.score).toBeGreaterThan(0);
    expect(session.state.best).toBe(session.state.score); // 最高分重新累积
  });
});

describe('设置持久化：每次改动都发出 settings 事件', () => {
  const settingsEvents = (events: ReturnType<GameSession['drain']>) =>
    events.flatMap((e) => (e.type === 'settings' ? [e.settings] : []));

  it('五个设置项改动都会通知表现层落盘', () => {
    const { session, now, drain } = createSession();

    session.setDifficulty('hard', now());
    session.setAddLevel(2, now());
    session.setSubMode(1, now());
    session.setSound(false);
    session.setAutoNext(false);

    const emitted = settingsEvents(drain());
    expect(emitted).toHaveLength(5);
    expect(emitted[emitted.length - 1]).toEqual({
      difficulty: 'hard',
      addLevel: 2,
      subMode: 1,
      sound: false,
      autoNext: false,
    });
  });

  it('值没变化时不重复写盘', () => {
    const { session, drain } = createSession({ settings: { ...DEFAULT_SETTINGS, sound: false } });

    session.setSound(false);
    expect(settingsEvents(drain())).toHaveLength(0);

    session.setSound(true);
    expect(settingsEvents(drain())).toHaveLength(1);
  });

  it('读回的设置会决定开局倒计时与首题难度', () => {
    const { session } = createSession({
      settings: { difficulty: 'hard', addLevel: 1, subMode: 0, sound: true, autoNext: true },
    });
    expect(session.state.timeLimit).toBe(30);
    expect(session.state.timeRemaining).toBe(30);
  });
});
