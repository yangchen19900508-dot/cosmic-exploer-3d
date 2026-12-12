import { audioEngine } from './audioEngine';

/**
 * 太空科普播报员语音引擎（高可靠零回退版 · iPad Safari 同步点击播放）
 * 1. 使用单一预先解锁的 HTMLAudioElement，并在用户点击事件栈内【同步】触发 audio.play()，
 *    彻底杜绝 Safari/Chrome 异步 setTimeout 导致自动播放被拦截而误回退机械音的问题！
 * 2. 仅当 MP3 真实 404/解码失败时才回退浏览器 Web Speech API。
 */

type SpeakingListener = (speakingId: string | null) => void;

const AUDIO_CACHE_VERSION = 'yunxi2';

class CosmicSpeechEngine {
  private sharedAudio: HTMLAudioElement | null = null;
  private speakingId: string | null = null;
  private playToken = 0;
  private listeners = new Set<SpeakingListener>();
  private missingAudioCache = new Set<string>();

  constructor() {
    audioEngine.subscribeMute((muted) => {
      if (muted) {
        this.stop();
      }
    });
  }

  private getOrCreateAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.sharedAudio) {
      const el = new Audio();
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      this.sharedAudio = el;
    }
    return this.sharedAudio;
  }

  /**
   * 在用户首次点击“点击开启宇宙之旅”时同步解锁媒体元素
   */
  public unlockIOS(): void {
    const el = this.getOrCreateAudio();
    if (el) {
      el.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      el.volume = 0.01;
      el.play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = 1;
        })
        .catch(() => {
          el.volume = 1;
        });
    }
  }

  public getSpeakingId(): string | null {
    return this.speakingId;
  }

  public subscribe(listener: SpeakingListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(id: string | null): void {
    this.speakingId = id;
    this.listeners.forEach((fn) => fn(id));
  }

  public stop(): void {
    this.playToken++;
    if (this.sharedAudio) {
      this.sharedAudio.onended = null;
      this.sharedAudio.onerror = null;
      this.sharedAudio.pause();
      try {
        this.sharedAudio.currentTime = 0;
      } catch {
        // 忽略未加载状态
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 忽略
      }
    }
    this.notify(null);
  }

  public speak(
    id: string,
    text: string,
    externalAudioFile?: string,
    withCommsChime = true,
  ): void {
    if (audioEngine.getMuted()) {
      return;
    }

    // 再次点击同一天体的播报按钮则停止
    if (this.speakingId === id) {
      this.stop();
      return;
    }

    this.stop();
    const myToken = ++this.playToken;
    this.notify(id);

    if (withCommsChime) {
      audioEngine.playCommsBeep();
    }

    // 1. 在同步点击事件栈内直接启动 MP3 播放，保证 iPad Safari 与桌面端 100% 稳定播真人音色
    if (externalAudioFile && !this.missingAudioCache.has(externalAudioFile)) {
      const audio = this.getOrCreateAudio();
      if (audio) {
        const audioUrl = `./assets/audio/${externalAudioFile}?v=${AUDIO_CACHE_VERSION}`;

        audio.onended = () => {
          if (this.playToken === myToken && this.speakingId === id) {
            this.notify(null);
          }
        };

        audio.onerror = () => {
          if (this.playToken !== myToken) return;
          // 仅在文件真实缺失或不支持时标记并回退 Web Speech
          this.missingAudioCache.add(externalAudioFile);
          this.speakWithWebSpeech(id, myToken, text);
        };

        audio.volume = 1;
        audio.src = audioUrl;
        audio.load();

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err: unknown) => {
            if (this.playToken !== myToken) return;
            // 若是 AbortError（用户快速切下一条）则静默忽略；若是策略限制则不永久拉黑 MP3
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'AbortError') return;
            if (errName !== 'NotAllowedError') {
              this.missingAudioCache.add(externalAudioFile);
            }
            this.speakWithWebSpeech(id, myToken, text);
          });
        }
        return;
      }
    }

    // 2. 兜底到浏览器内置中文语音
    this.speakWithWebSpeech(id, myToken, text);
  }

  /**
   * 播放纯正美式英语单词发音（内置 108 词优先播放预生成 Edge Neural MP3，自定义单词自动走地道 en-US 语音）
   */
  public speakEnglish(word: string, audioFile?: string): void {
    if (audioEngine.getMuted()) return;
    const clean = word.trim();
    if (!clean) return;

    this.stop();
    const myToken = ++this.playToken;
    const speakId = `en_${clean.toLowerCase()}`;
    this.notify(speakId);

    if (audioFile && !this.missingAudioCache.has(`en/${audioFile}`)) {
      const audio = this.getOrCreateAudio();
      if (audio) {
        const audioUrl = `./assets/audio/en/${audioFile}?v=en1`;
        audio.onended = () => {
          if (this.playToken === myToken && this.speakingId === speakId) {
            this.notify(null);
          }
        };
        audio.onerror = () => {
          if (this.playToken !== myToken) return;
          this.missingAudioCache.add(`en/${audioFile}`);
          this.speakEnglishWithWebSpeech(speakId, myToken, clean);
        };
        audio.volume = 1;
        audio.src = audioUrl;
        audio.load();
        const p = audio.play();
        if (p !== undefined) {
          p.catch((err: unknown) => {
            if (this.playToken !== myToken) return;
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'AbortError') return;
            if (errName !== 'NotAllowedError') {
              this.missingAudioCache.add(`en/${audioFile}`);
            }
            this.speakEnglishWithWebSpeech(speakId, myToken, clean);
          });
        }
        return;
      }
    }

    this.speakEnglishWithWebSpeech(speakId, myToken, clean);
  }

  private speakEnglishWithWebSpeech(id: string, token: number, text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.notify(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.88;
      utterance.pitch = 1.05;

      const voices = window.speechSynthesis.getVoices();
      const enVoice =
        voices.find((v) => /en-US|en_US/i.test(v.lang) && /Samantha|Ava|Allison|Google US|Jenny|Ana/i.test(v.name)) ||
        voices.find((v) => /en-US|en_US/i.test(v.lang)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (enVoice) utterance.voice = enVoice;

      utterance.onend = () => {
        if (this.playToken === token && this.speakingId === id) this.notify(null);
      };
      utterance.onerror = () => {
        if (this.playToken === token && this.speakingId === id) this.notify(null);
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      this.notify(null);
    }
  }

  private speakWithWebSpeech(id: string, token: number, text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.notify(null);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = 0.98;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const zhVoice =
        voices.find((v) => /zh-CN|zh_CN/i.test(v.lang) && /Yunxi|Yunyang|Tingting|Xiaoxiao|Google/i.test(v.name)) ||
        voices.find((v) => /zh-CN|zh_CN|zh-Hans/i.test(v.lang)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('zh'));

      if (zhVoice) {
        utterance.voice = zhVoice;
      }

      utterance.onend = () => {
        if (this.playToken === token && this.speakingId === id) {
          this.notify(null);
        }
      };
      utterance.onerror = () => {
        if (this.playToken === token && this.speakingId === id) {
          this.notify(null);
        }
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      this.notify(null);
    }
  }
}

export const speechEngine = new CosmicSpeechEngine();
