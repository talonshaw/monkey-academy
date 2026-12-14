/**
 * 存档：带前缀的键值存储，供各游戏共用。
 * 键名 = 前缀 + key，保持与旧版存档兼容（前缀 "math" + "Best" → "mathBest"）。
 * localStorage 在受限 WebView / file:// 下可能抛错，此时退化为内存存储。
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface GameStorage {
  readNumber(key: string, fallback?: number): number;
  writeNumber(key: string, value: number): void;
  readJson<T>(key: string, fallback: T): T;
  writeJson(key: string, value: unknown): void;
  remove(key: string): void;
}

function safeLocalStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    const ls = window.localStorage;
    const probe = '__probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

export function createStorage(prefix: string, backend: StorageLike | null = safeLocalStorage()): GameStorage {
  const memory = new Map<string, string>();

  const fullKey = (key: string) => `${prefix}${key}`;

  const read = (key: string): string | null => {
    if (!backend) return memory.get(fullKey(key)) ?? null;
    try {
      return backend.getItem(fullKey(key));
    } catch {
      return memory.get(fullKey(key)) ?? null;
    }
  };

  const write = (key: string, value: string): void => {
    if (backend) {
      try {
        backend.setItem(fullKey(key), value);
        return;
      } catch {
        /* 落盘失败时退回内存 */
      }
    }
    memory.set(fullKey(key), value);
  };

  return {
    readNumber(key, fallback = 0) {
      const raw = read(key);
      const value = Number(raw ?? fallback);
      return Number.isFinite(value) ? value : fallback;
    },
    writeNumber(key, value) {
      write(key, String(value));
    },
    readJson<T>(key: string, fallback: T): T {
      try {
        const raw = read(key);
        return raw === null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
    writeJson(key, value) {
      write(key, JSON.stringify(value));
    },
    remove(key) {
      const storageKey = fullKey(key);
      memory.delete(storageKey);
      if (!backend) return;
      try {
        backend.removeItem(storageKey);
      } catch {
        /* 忽略 */
      }
    },
  };
}
