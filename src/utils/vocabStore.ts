import { BUILTIN_VOCAB_WORDS } from '../data/vocabData';
import { VocabCategory, VocabWord } from '../types/cosmos';

const CUSTOM_WORDS_KEY = 'cosmic_explorer_vocab_custom_v1';
const DISABLED_IDS_KEY = 'cosmic_explorer_vocab_disabled_v1';
const MASTERY_KEY = 'cosmic_explorer_vocab_mastery_v1';

export interface VocabStateSnapshot {
  allWords: VocabWord[];
  customWords: VocabWord[];
  disabledIds: string[];
  masteredIds: string[];
}

type Listener = (snapshot: VocabStateSnapshot) => void;

class VocabStore {
  private customWords: VocabWord[] = [];
  private disabledIds = new Set<string>();
  private masteredIds = new Set<string>();
  private listeners = new Set<Listener>();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const rawCustom = localStorage.getItem(CUSTOM_WORDS_KEY);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom);
        if (Array.isArray(parsed)) {
          this.customWords = parsed.filter((w) => w && w.id && w.word && w.meaning);
        }
      }
      const rawDisabled = localStorage.getItem(DISABLED_IDS_KEY);
      if (rawDisabled) {
        const parsed = JSON.parse(rawDisabled);
        if (Array.isArray(parsed)) {
          this.disabledIds = new Set(parsed);
        }
      }
      const rawMastery = localStorage.getItem(MASTERY_KEY);
      if (rawMastery) {
        const parsed = JSON.parse(rawMastery);
        if (Array.isArray(parsed)) {
          this.masteredIds = new Set(parsed);
        }
      }
    } catch {
      // 忽略私密模式配额异常
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(this.customWords));
      localStorage.setItem(DISABLED_IDS_KEY, JSON.stringify(Array.from(this.disabledIds)));
      localStorage.setItem(MASTERY_KEY, JSON.stringify(Array.from(this.masteredIds)));
    } catch {
      // 忽略
    }
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): VocabStateSnapshot {
    return {
      allWords: [...this.customWords, ...BUILTIN_VOCAB_WORDS],
      customWords: [...this.customWords],
      disabledIds: Array.from(this.disabledIds),
      masteredIds: Array.from(this.masteredIds),
    };
  }

  public getActiveWords(filter: 'all' | VocabCategory = 'all'): VocabWord[] {
    const all = [...this.customWords, ...BUILTIN_VOCAB_WORDS];
    return all.filter((w) => {
      if (this.disabledIds.has(w.id)) return false;
      if (filter === 'all') return true;
      return w.category === filter;
    });
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public addWord(input: {
    word: string;
    meaning: string;
    example?: string;
    emoji?: string;
  }): VocabWord | null {
    const cleanWord = input.word.trim();
    const cleanMeaning = input.meaning.trim();
    if (!cleanWord || !cleanMeaning) return null;

    const newItem: VocabWord = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word: cleanWord,
      meaning: cleanMeaning,
      category: 'custom',
      emoji: input.emoji?.trim() || '⭐',
      example: input.example?.trim() || undefined,
      isCustom: true,
    };

    // 若已存在同名自定义词则覆盖更新
    this.customWords = [
      newItem,
      ...this.customWords.filter((w) => w.word.toLowerCase() !== cleanWord.toLowerCase()),
    ];
    this.disabledIds.delete(newItem.id);
    this.persist();
    return newItem;
  }

  /**
   * 批量导入：每行支持 "word, 中文" / "word - 中文" / "word 空格 中文"
   */
  public bulkAdd(rawText: string): number {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let added = 0;

    for (const line of lines) {
      let word = '';
      let meaning = '';
      const sepMatch = line.match(/^([a-zA-Z][a-zA-Z\s'-]{0,36})[\s,，:：=\-—|]+(.+)$/);
      if (sepMatch) {
        word = sepMatch[1].trim();
        meaning = sepMatch[2].trim();
      }
      if (word && meaning) {
        const res = this.addWord({ word, meaning });
        if (res) added++;
      }
    }
    return added;
  }

  /**
   * 删除单词：自定义单词彻底移除；内置单词标记为已删除/停用（可随时恢复）
   */
  public removeWord(id: string): void {
    const isCustom = this.customWords.some((w) => w.id === id);
    if (isCustom) {
      this.customWords = this.customWords.filter((w) => w.id !== id);
      this.disabledIds.delete(id);
    } else {
      this.disabledIds.add(id);
    }
    this.persist();
  }

  public restoreWord(id: string): void {
    this.disabledIds.delete(id);
    this.persist();
  }

  public restoreAllBuiltin(): void {
    this.disabledIds.clear();
    this.persist();
  }

  public markMastered(id: string): void {
    if (!this.masteredIds.has(id)) {
      this.masteredIds.add(id);
      this.persist();
    }
  }
}

export const vocabStore = new VocabStore();
