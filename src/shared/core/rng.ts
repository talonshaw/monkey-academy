/** 可注入的随机源：生产用 Math.random，单测用固定种子。 */
export interface Rng {
  next(): number;
}

export const mathRng: Rng = { next: () => Math.random() };

/** mulberry32：小而稳的种子随机数，便于复现测试 */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** [0, n) 的整数 */
export function rnd(rng: Rng, n: number): number {
  return Math.floor(rng.next() * n);
}
