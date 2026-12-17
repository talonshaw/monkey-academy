import { defineConfig } from 'vitest/config';

/**
 * 别名替换目标必须是绝对路径。这里用 import.meta.url 推导，
 * 避免为一份构建配置额外引入 @types/node（Windows 下 file URL 会带前导斜杠，需剥掉）。
 */
const abs = (path: string): string => {
  const { pathname } = new URL(path, import.meta.url);
  return decodeURIComponent(pathname).replace(/^\/([A-Za-z]:)/, '$1');
};

export default defineConfig({
  // 相对路径产物：便于 WebView2 桌面壳与 Android TV 本地静态服务器直接加载
  base: './',
  resolve: {
    // 用正则限定前缀，避免 '@' 抢先命中 '@assets/...'
    alias: [
      { find: /^@assets\//, replacement: `${abs('./src/assets')}/` },
      { find: /^@\//, replacement: `${abs('./src')}/` },
    ],
  },
  build: {
    // 兼容下限取 Chromium 66：小米电视 MIUI TV 2.28 系统 WebView 为 66.0.3359.158。
    // 产物由 esbuild 降级 ES2020 语法；运行时 API 与 CSS 仍避开 Chromium 66 不支持的能力。
    target: ['chrome66'],
    cssTarget: ['chrome66'],
    outDir: 'dist',
    // 构建产物全部落在 dist/assets；public/ 下的静态文件保持原名留在 dist 根
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        // 产物统一带 monkey-academy 前缀，便于桌面壳/电视端识别与分发
        entryFileNames: 'assets/monkey-academy-[hash].js',
        chunkFileNames: 'assets/monkey-academy-[hash].js',
        assetFileNames: 'assets/monkey-academy-[hash][extname]',
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: true,
    port: 4173,
  },
  // 测试配置与构建配置合并，避免两份 defineConfig 各自漂移
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
