import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Volume2,
  RotateCcw,
  Search,
  Upload,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { VocabCategory } from '../types/cosmos';
import { vocabStore, VocabStateSnapshot } from '../utils/vocabStore';
import { speechEngine } from '../utils/speechEngine';
import { audioEngine } from '../utils/audioEngine';

interface VocabManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VocabManagerModal: React.FC<VocabManagerModalProps> = ({ isOpen, onClose }) => {
  const [snap, setSnap] = useState<VocabStateSnapshot>(() => vocabStore.getSnapshot());
  const [tab, setTab] = useState<'all' | VocabCategory | 'removed'>('all');
  const [search, setSearch] = useState('');

  // 单个新增表单
  const [newWord, setNewWord] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');

  // 批量导入面板
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => vocabStore.subscribe(setSnap), []);

  const disabledSet = useMemo(() => new Set(snap.disabledIds), [snap.disabledIds]);
  const masteredSet = useMemo(() => new Set(snap.masteredIds), [snap.masteredIds]);

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snap.allWords.filter((w) => {
      const isRemoved = disabledSet.has(w.id);
      if (tab === 'removed') {
        if (!isRemoved) return false;
      } else {
        if (isRemoved) return false;
        if (tab !== 'all' && w.category !== tab) return false;
      }
      if (!q) return true;
      return w.word.toLowerCase().includes(q) || w.meaning.toLowerCase().includes(q);
    });
  }, [snap.allWords, disabledSet, tab, search]);

  if (!isOpen) return null;

  const flashMsg = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3200);
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const added = vocabStore.addWord({
      word: newWord,
      meaning: newMeaning,
      example: newExample,
    });
    if (!added) {
      flashMsg('请输入英文单词和对应的中文释义哦！');
      return;
    }
    audioEngine.playChime();
    setNewWord('');
    setNewMeaning('');
    setNewExample('');
    flashMsg(`✅ 已添加「${added.word} (${added.meaning})」，下局行星防御立刻生效！`);
  };

  const handleBulkImport = () => {
    const count = vocabStore.bulkAdd(bulkText);
    if (count === 0) {
      flashMsg('未识别到有效行，请每行按「单词, 中文」格式粘贴，例如：comet, 彗星');
      return;
    }
    audioEngine.playVictoryFanfare();
    setBulkText('');
    setShowBulk(false);
    flashMsg(`🎉 成功批量导入 ${count} 个新单词！`);
  };

  const activeTotal = snap.allWords.length - snap.disabledIds.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
      <div className="glass-panel rounded-3xl w-full max-w-4xl max-h-[90vh] border-2 border-sky-400/50 shadow-2xl flex flex-col overflow-hidden">
        {/* 头部 */}
        <div className="px-5 py-4 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                📚 英语词库管理（添加 / 批量导入 / 删除单词）
              </h2>
              <p className="text-xs text-slate-300">
                当前可用 <strong className="text-emerald-300">{activeTotal}</strong> 词（自定义{' '}
                <strong className="text-amber-300">{snap.customWords.length}</strong> 词 · 已攻克{' '}
                <strong className="text-sky-300">{snap.masteredIds.length}</strong> 词）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 快速添加单词区 */}
        <div className="p-4 bg-slate-900/70 border-b border-slate-800 space-y-3 shrink-0">
          <form onSubmit={handleAddSingle} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="英文单词（如 volcano）"
              className="sm:col-span-3 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-sky-400 text-sm text-white outline-none"
            />
            <input
              type="text"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              placeholder="中文意思（如 火山）"
              className="sm:col-span-3 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-sky-400 text-sm text-white outline-none"
            />
            <input
              type="text"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              placeholder="可选英文例句（留空也可）"
              className="sm:col-span-4 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-sky-400 text-sm text-white outline-none"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white text-sm font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>添加</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowBulk((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{showBulk ? '收起批量导入' : '📋 批量粘贴课本单词（佳音单元一键导入）'}</span>
            </button>

            {feedback && (
              <span className="text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 px-3 py-1 rounded-full">
                {feedback}
              </span>
            )}
          </div>

          {showBulk && (
            <div className="space-y-2 p-3 rounded-2xl bg-slate-950/80 border border-amber-400/35">
              <p className="text-xs text-slate-300">
                每行粘贴一个单词（支持逗号、空格或短横线分隔，例如：<code className="text-amber-200">astronaut, 宇航员</code> 或 <code className="text-amber-200">mountain 高山</code>）：
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'astronaut, 宇航员\nvolcano, 火山\nweather 天气'}
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white outline-none focus:border-amber-400"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleBulkImport}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  🚀 一键导入这些单词
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 分类筛选 + 搜索栏 */}
        <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `全部可用 (${activeTotal})` },
                { id: 'custom', label: `⭐ 我的自定义 (${snap.customWords.length})` },
                { id: 'space', label: '🪐 太空词库' },
                { id: 'grade2', label: '📚 二年级/佳音' },
                { id: 'removed', label: `🗑️ 已删除 (${snap.disabledIds.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                  tab === t.id
                    ? 'bg-sky-500/30 border-sky-400 text-white'
                    : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索英文或中文..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {/* 单词列表 */}
        <div className="hud-scroll overflow-y-auto p-4 flex-1">
          {tab === 'removed' && snap.disabledIds.length > 0 && (
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  vocabStore.restoreAllBuiltin();
                  flashMsg('✅ 已恢复全部内置词库！');
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>一键恢复全部已删除的内置词</span>
              </button>
            </div>
          )}

          {filteredWords.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              {tab === 'custom'
                ? '还没有添加自定义单词，在上方输入框填入英文和中文即可秒加！'
                : '当前筛选下没有单词。'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredWords.map((w) => {
                const isRemoved = disabledSet.has(w.id);
                const isMastered = masteredSet.has(w.id);
                return (
                  <div
                    key={w.id}
                    className="rounded-2xl p-3 bg-slate-900/75 border border-slate-700/70 hover:border-sky-400/45 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => speechEngine.speakEnglish(w.word, w.audioFile)}
                        className="w-9 h-9 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
                        title="点击试听纯正美式发音"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-white truncate">
                            {w.emoji} {w.word}
                          </span>
                          {w.isCustom && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/40 font-bold">
                              自定义
                            </span>
                          )}
                          {isMastered && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="text-xs text-slate-300 truncate">{w.meaning}</div>
                      </div>
                    </div>

                    {isRemoved ? (
                      <button
                        type="button"
                        onClick={() => vocabStore.restoreWord(w.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-xs font-bold shrink-0 cursor-pointer"
                      >
                        恢复
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          vocabStore.removeWord(w.id);
                        }}
                        className="w-9 h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/35 border border-rose-400/40 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
                        title={w.isCustom ? '永久删除此单词' : '从出题词库移除此词'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
