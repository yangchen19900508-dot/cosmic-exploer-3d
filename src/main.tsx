import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// 自动清理并卸载早期版本的 Service Worker 与旧缓存，确保 iPad 每次打开自动获取最新版 2.0 宇宙沙盒
if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => {
          reg.unregister().catch(() => {});
        });
      })
      .catch(() => {});
  }
  if ('caches' in window) {
    window.caches
      .keys()
      .then((keys) => {
        keys.forEach((key) => {
          window.caches.delete(key).catch(() => {});
        });
      })
      .catch(() => {});
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
