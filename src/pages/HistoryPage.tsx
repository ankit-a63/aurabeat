import React from 'react';
import { Disc3, Download, History, Trash2, Youtube } from 'lucide-react';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';

export const HistoryPage: React.FC = () => {
  const { history, clearHistory } = useLocalLibraryStore();

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurabeat-session-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[960px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1c1e26] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            PLAYED SETS ARCHIVE
          </div>
          <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
            SESSION HISTORY
          </h1>
        </div>

        {history.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2d3a] bg-[#0a0b10] px-4 py-2 font-condensed text-xs font-bold text-slate-200 hover:border-[#c8ff00]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              EXPORT JSON
            </button>
            <button
              type="button"
              onClick={() => clearHistory()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-950/30 px-4 py-2 font-condensed text-xs font-bold text-rose-200 hover:bg-rose-900/40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              CLEAR
            </button>
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#23252e] p-10 text-center text-sm text-slate-400">
          No sessions recorded yet. Approve &amp; play a set in YouTube AI DJ to save it here.
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((item) => (
            <article key={item.id} className="ab-panel rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-condensed text-xs font-bold ${
                      item.engine === 'youtube'
                        ? 'bg-[#c8ff00] text-[#070707]'
                        : 'bg-violet-500 text-white'
                    }`}
                  >
                    {item.engine === 'youtube' ? (
                      <Youtube className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Disc3 className="h-3 w-3" aria-hidden="true" />
                    )}
                    {item.engine === 'youtube' ? 'YOUTUBE AI DJ' : 'LOCAL STUDIO'}
                  </span>
                  <h2 className="font-condensed text-2xl font-extrabold text-white">
                    {item.label}
                  </h2>
                </div>
                <time className="font-mono-tech text-xs text-slate-500">
                  {new Date(item.startedAt).toLocaleString()}
                </time>
              </div>
              <p className="mt-1 text-xs text-slate-400">{item.configSummary}</p>

              {item.tracks.length > 0 && (
                <ul className="mt-3 grid grid-cols-1 gap-1.5 border-t border-[#1c1e26] pt-3 text-xs text-slate-300 sm:grid-cols-2 lg:grid-cols-4">
                  {item.tracks.map((t, idx) => (
                    <li key={`${t.id}-${idx}`} className="truncate rounded-lg bg-black px-2.5 py-1.5 border border-[#1a1c24]">
                      <span className="font-mono-tech text-slate-500">{idx + 1}. </span>
                      <span className="font-medium text-white">{t.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
