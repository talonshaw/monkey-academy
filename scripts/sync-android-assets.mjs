/**
 * 把 vite 构建产物同步进 Android 壳的 assets/www。
 * 壳只加载这一份 dist，与 Windows(Tauri) 共用同一份前端代码。
 */
import { cp, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = resolve('dist');
const DEST = resolve('android/app/src/main/assets/www');

if (!existsSync(SRC)) {
  throw new Error('dist 不存在，先执行 npm run build');
}

await rm(DEST, { recursive: true, force: true });
await mkdir(DEST, { recursive: true });
await cp(SRC, DEST, { recursive: true });

console.log(`已同步 dist → ${DEST}`);
