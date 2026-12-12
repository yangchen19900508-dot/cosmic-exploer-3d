import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 保留 public/manifest.webmanifest 支持 iPad 全屏主屏幕 App，
// 移除 Service Worker 拦截（配合 public/sw.js 自毁清理），彻底杜绝 iPad 缓存锁死与刷新失败。
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: [
            '@react-three/fiber',
            '@react-three/drei',
            '@react-three/postprocessing',
            'postprocessing',
          ],
        },
      },
    },
  },
});
