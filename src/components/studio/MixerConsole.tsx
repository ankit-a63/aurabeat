import React from 'react';
import { Headphones, RotateCcw, Shield, Sliders, Volume2 } from 'lucide-react';
import { DeckId } from '@/audio/localDjEngine';
import { useStudioStore } from '@/store/useStudioStore';
import { useSettingsStore } from '@/store/useSettingsStore';

export const MixerConsole: React.FC = () => {
  const {
    deckA,
    deckB,
    crossfader,
    masterVolume,
    setDeckVolume,
    setDeckGain,
    setDeckEq,
    setDeckFilter,
    triggerFade,
    toggleCueMonitor,
    setCrossfader,
    setMasterVolume,
  } = useStudioStore();

  const { masterLimiterEnabled } = useSettingsStore();

  const renderChannelStrip = (deckId: DeckId) => {
    const deck = deckId === 'A' ? deckA : deckB;
    const accent = deckId === 'A' ? 'text-[#d4ff33]' : 'text-violet-300';
    const filterLabel =
      Math.abs(deck.filterValue) < 0.04
        ? 'OFF'
        : deck.filterValue < 0
          ? `LPF ${Math.round((1 + deck.filterValue) * 100)}%`
          : `HPF ${Math.round(deck.filterValue * 100)}%`;

    return (
      <div className="space-y-3 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        <div className="flex items-center justify-between">
          <span className={`font-display text-xs font-bold ${accent}`}>CH {deckId}</span>
          <button
            type="button"
            onClick={() => toggleCueMonitor(deckId)}
            aria-pressed={deck.cueMonitor}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
              deck.cueMonitor
                ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                : 'border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            <Headphones className="h-3 w-3" aria-hidden="true" />
            CUE
          </button>
        </div>

        {/* Gain Trim */}
        <div>
          <div className="flex justify-between text-[11px] text-slate-400">
            <label htmlFor={`gain-${deckId}`}>Gain</label>
            <span className="font-mono-tech text-slate-200">{Math.round(deck.gain * 100)}%</span>
          </div>
          <input
            id={`gain-${deckId}`}
            type="range"
            min={0.2}
            max={1.5}
            step={0.02}
            value={deck.gain}
            onChange={(e) => setDeckGain(deckId, Number(e.target.value))}
            className="ab-slider mt-1 w-full"
          />
        </div>

        {/* 3-Band EQ */}
        <div className="space-y-2 border-t border-slate-800/80 pt-2">
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
            <span>3-BAND EQ</span>
            <button
              type="button"
              onClick={() => {
                setDeckEq(deckId, 'high', 0);
                setDeckEq(deckId, 'mid', 0);
                setDeckEq(deckId, 'low', 0);
              }}
              className="inline-flex items-center gap-0.5 text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" /> Flat
            </button>
          </div>
          {(
            [
              { key: 'high', label: 'HI', val: deck.eqTreble },
              { key: 'mid', label: 'MID', val: deck.eqMid },
              { key: 'low', label: 'LOW', val: deck.eqBass },
            ] as const
          ).map((band) => (
            <div key={band.key}>
              <div className="flex justify-between text-[10px] text-slate-400">
                <label htmlFor={`eq-${deckId}-${band.key}`}>{band.label}</label>
                <span className="font-mono-tech text-slate-200">
                  {band.val > 0 ? `+${band.val}` : band.val} dB
                </span>
              </div>
              <input
                id={`eq-${deckId}-${band.key}`}
                type="range"
                min={-18}
                max={12}
                step={0.5}
                value={band.val}
                onChange={(e) => setDeckEq(deckId, band.key, Number(e.target.value))}
                className="ab-slider mt-0.5 w-full"
              />
            </div>
          ))}
        </div>

        {/* Sweepable Filter (LPF / HPF) */}
        <div className="border-t border-slate-800/80 pt-2">
          <div className="flex justify-between text-[11px] text-slate-400">
            <label htmlFor={`filter-${deckId}`}>Filter</label>
            <button
              type="button"
              onClick={() => setDeckFilter(deckId, 0)}
              className="font-mono-tech text-[10px] text-[#d4ff33] hover:underline"
            >
              {filterLabel}
            </button>
          </div>
          <input
            id={`filter-${deckId}`}
            type="range"
            min={-1}
            max={1}
            step={0.02}
            value={deck.filterValue}
            onChange={(e) => setDeckFilter(deckId, Number(e.target.value))}
            className="ab-slider mt-1 w-full"
          />
          <div className="mt-0.5 flex justify-between text-[9px] text-slate-500">
            <span>LPF</span>
            <span>OFF</span>
            <span>HPF</span>
          </div>
        </div>

        {/* Channel Volume Fader + Auto Fade */}
        <div className="border-t border-slate-800/80 pt-2">
          <div className="flex justify-between text-[11px] text-slate-400">
            <label htmlFor={`vol-${deckId}`}>Channel Fader</label>
            <span className="font-mono-tech text-white">{Math.round(deck.volume * 100)}%</span>
          </div>
          <input
            id={`vol-${deckId}`}
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={deck.volume}
            onChange={(e) => setDeckVolume(deckId, Number(e.target.value))}
            className="ab-slider mt-1 w-full"
          />
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => triggerFade(deckId, 'in')}
              className="rounded-lg border border-slate-700 bg-slate-900 py-1 text-[10px] font-semibold text-slate-300 hover:border-[#c8ff00]/50 hover:text-white"
            >
              Fade In
            </button>
            <button
              type="button"
              onClick={() => triggerFade(deckId, 'out')}
              className="rounded-lg border border-slate-700 bg-slate-900 py-1 text-[10px] font-semibold text-slate-300 hover:border-amber-400/50 hover:text-white"
            >
              Fade Out
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Dual Deck Mixer Console"
      className="ab-panel-glow flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div>
        <div className="mb-3 flex items-center justify-between border-b border-[#1c1e26] pb-2.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
            <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white">
              WEB AUDIO MIXER
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            <Shield className="h-3 w-3" aria-hidden="true" />
            {masterLimiterEnabled ? 'Limiter On' : 'Limiter Off'}
          </span>
        </div>

        {/* Master Output */}
        <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="master-vol" className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Volume2 className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
              Master Out
            </label>
            <span className="font-mono-tech text-[#d4ff33]">{Math.round(masterVolume * 100)}%</span>
          </div>
          <input
            id="master-vol"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={masterVolume}
            onChange={(e) => setMasterVolume(Number(e.target.value))}
            className="ab-slider mt-1.5 w-full"
          />
        </div>

        {/* Dual Channel Strips */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2">
          {renderChannelStrip('A')}
          {renderChannelStrip('B')}
        </div>
      </div>

      {/* Equal Power Crossfader */}
      <div className="mt-4 rounded-xl border border-violet-500/30 bg-slate-950/90 p-3">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold">
          <button
            type="button"
            onClick={() => setCrossfader(-1)}
            className="rounded px-2 py-0.5 text-[#d4ff33] hover:bg-[#c8ff00]/15"
          >
            DECK A
          </button>
          <button
            type="button"
            onClick={() => setCrossfader(0)}
            className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
          >
            CENTER
          </button>
          <button
            type="button"
            onClick={() => setCrossfader(1)}
            className="rounded px-2 py-0.5 text-violet-300 hover:bg-violet-500/15"
          >
            DECK B
          </button>
        </div>
        <input
          aria-label="Crossfader between Deck A and Deck B"
          type="range"
          min={-1}
          max={1}
          step={0.01}
          value={crossfader}
          onChange={(e) => setCrossfader(Number(e.target.value))}
          className="ab-crossfader w-full"
        />
        <p className="mt-2 text-center text-[10px] text-slate-400">
          Equal-power cosine/sine curve • Cue Monitor taps pre-fader bus to main output
        </p>
      </div>
    </section>
  );
};
