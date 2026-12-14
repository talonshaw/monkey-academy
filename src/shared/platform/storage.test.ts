import { describe, expect, it } from 'vitest';
import { createStorage, type StorageLike } from './storage';

function fakeBackend(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('存档层', () => {
  it('按前缀写入，兼容旧版键名', () => {
    const backend = fakeBackend();
    const store = createStorage('math', backend);
    store.writeNumber('Best', 120);
    expect(backend.data.get('mathBest')).toBe('120');
    expect(store.readNumber('Best')).toBe(120);
  });

  it('读不到时返回兜底值', () => {
    const store = createStorage('math', fakeBackend());
    expect(store.readNumber('Best')).toBe(0);
    expect(store.readNumber('Best', 7)).toBe(7);
    expect(store.readJson('Collection', [])).toEqual([]);
  });

  it('JSON 读写与损坏数据兜底', () => {
    const backend = fakeBackend();
    const store = createStorage('math', backend);
    store.writeJson('Collection', [1, 2, 3]);
    expect(store.readJson('Collection', [])).toEqual([1, 2, 3]);
    backend.data.set('mathCollection', '{oops');
    expect(store.readJson('Collection', [])).toEqual([]);
  });

  it('不同前缀互不干扰', () => {
    const backend = fakeBackend();
    createStorage('math', backend).writeNumber('Best', 10);
    createStorage('pinyin', backend).writeNumber('Best', 20);
    expect(createStorage('math', backend).readNumber('Best')).toBe(10);
    expect(createStorage('pinyin', backend).readNumber('Best')).toBe(20);
  });

  it('按前缀删除，不会误删其它游戏的存档', () => {
    const backend = fakeBackend();
    const math = createStorage('math', backend);
    const pinyin = createStorage('pinyin', backend);
    math.writeNumber('Best', 99);
    math.writeJson('Collection', [1, 2]);
    pinyin.writeNumber('Best', 42);
    pinyin.writeJson('Collection', [7]);

    for (const key of ['Best', 'Collection', 'FoodCounts']) math.remove(key);

    expect(backend.data.has('mathBest')).toBe(false);
    expect(backend.data.has('mathCollection')).toBe(false);
    expect(math.readNumber('Best')).toBe(0);
    expect(math.readJson('Collection', [])).toEqual([]);
    // 另一个游戏的存档原样保留
    expect(pinyin.readNumber('Best')).toBe(42);
    expect(pinyin.readJson('Collection', [])).toEqual([7]);
  });

  it('没有可用后端时退化为内存存储', () => {
    const store = createStorage('math', null);
    store.writeNumber('Best', 5);
    expect(store.readNumber('Best')).toBe(5);
    store.remove('Best');
    expect(store.readNumber('Best')).toBe(0);
  });
});
