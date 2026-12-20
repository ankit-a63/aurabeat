import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Sun, X } from 'lucide-react';
import { fetchCatalogCounts } from '@/api/youtubeApi';
import { EnergyLevel, YouTubeSessionConfig } from '@/types/music';

interface StyleItem {
  id: string;
  label: string;
  count: number;
}

interface CatalogCountsResponse {
  ok?: boolean;
  counts?: Record<string, number>;
  stylesByLanguage?: Record<string, StyleItem[]>;
  artistsByLanguage?: Record<string, string[]>;
  apiConfigured?: boolean;
}

interface NauxSetWizardProps {
  config: YouTubeSessionConfig;
  isDiscovering: boolean;
  discoverError: string | null;
  onUpdateConfig: (patch: Partial<YouTubeSessionConfig>) => void;
  onBuildSet: (overrideConfig?: YouTubeSessionConfig) => Promise<void> | void;
  embedded?: boolean;
}

const WIZARD_LANGUAGES = [
  { id: 'Hindi', label: 'HINDI', badge: '' },
  { id: 'Punjabi', label: 'PUNJABI', badge: '' },
  { id: 'Bhakti', label: 'BHAKTI', badge: 'HINDI + BHOJPURI' },
  { id: 'Bhojpuri', label: 'BHOJPURI', badge: '' },
  { id: 'Rajasthani', label: 'RAJASTHANI', badge: 'JUST DROPPED' },
  { id: 'Marathi', label: 'MARATHI', badge: '' },
  { id: 'Haryanvi', label: 'HARYANVI', badge: '' },
  { id: 'Tamil', label: 'TAMIL', badge: '' },
  { id: 'Telugu', label: 'TELUGU', badge: '' },
  { id: 'Gujarati', label: 'GUJARATI', badge: '' },
  { id: 'English', label: 'ENGLISH', badge: '' },
] as const;

const NIGHT_PHASES: {
  id: EnergyLevel;
  label: string;
  sub: string;
}[] = [
  { id: 'High', label: 'ONLY BANGERS', sub: 'High energy only, no slow songs' },
  { id: 'Low', label: 'WARMING UP', sub: 'People arriving, building slowly' },
  { id: 'Progressive', label: 'PEAK', sub: 'Peak energy, keep the floor moving' },
  { id: 'Medium', label: 'WINDING DOWN', sub: 'Late night, smooth slowdown' },
];

const CROWD_OPTIONS = [
  { id: 'Small Group', label: '4-6', sub: 'Music you can talk over' },
  { id: 'Friends', label: '10-20', sub: 'A proper party' },
  { id: 'Large Party', label: '20+', sub: 'A dancefloor' },
] as const;

const FALLBACK_STYLES: StyleItem[] = [
  { id: 'Dance', label: 'DANCE', count: 0 },
  { id: 'Retro', label: 'RETRO', count: 0 },
  { id: 'Romantic', label: 'ROMANTIC', count: 0 },
  { id: 'Hip-Hop', label: 'DESI HIP-HOP', count: 0 },
];

const STYLE_TO_GENRE_MOOD: Record<string, { genre: string; mood: string }> = {
  Dance: { genre: 'Bollywood', mood: 'Dance' },
  Bhakti: { genre: 'Bhakti', mood: 'Celebration' },
  'Hindi + Bhojpuri': { genre: 'Bhakti', mood: 'Celebration' },
  'Hindi Bhakti': { genre: 'Bhakti', mood: 'Celebration' },
  'Bhojpuri Bhakti': { genre: 'Bhakti', mood: 'Celebration' },
  Party: { genre: 'Bollywood', mood: 'Party' },
  Retro: { genre: 'Retro', mood: 'Relaxed' },
  Romantic: { genre: 'Romantic', mood: 'Romantic' },
  Wedding: { genre: 'Wedding', mood: 'Celebration' },
  Folk: { genre: 'Folk', mood: 'Celebration' },
  'Hip-Hop': { genre: 'Hip-Hop', mood: 'Energetic' },
  'Desi Hip-Hop': { genre: 'Hip-Hop', mood: 'Energetic' },
  Pop: { genre: 'Pop', mood: 'Party' },
  EDM: { genre: 'EDM', mood: 'Energetic' },
  'Lo-fi': { genre: 'Lo-fi', mood: 'Chill' },
  Workout: { genre: 'Workout', mood: 'Energetic' },
  Chill: { genre: 'Lo-fi', mood: 'Chill' },
};

export const NauxSetWizard: React.FC<NauxSetWizardProps> = ({
  config,
  isDiscovering,
  discoverError,
  onUpdateConfig,
  onBuildSet,
  embedded = false,
}) => {
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [stylesByLanguage, setStylesByLanguage] = useState<Record<string, StyleItem[]>>({});
  const [artistsByLanguage, setArtistsByLanguage] = useState<Record<string, string[]>>({});
  const [apiConfigured, setApiConfigured] = useState(false);

  const [selectedLangs, setSelectedLangs] = useState<string[]>(() => {
    const initial = String(config.language || 'Hindi')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return initial.length > 0 ? initial : ['Hindi'];
  });

  // Track chosen style keys per language, e.g. "Hindi::Dance"
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<string[]>(config.artists || []);
  const [artistQuery, setArtistQuery] = useState('');

  useEffect(() => {
    fetchCatalogCounts()
      .then((d: CatalogCountsResponse) => {
        if (!d?.ok) return;
        if (d.counts) setCounts(d.counts);
        if (d.stylesByLanguage) setStylesByLanguage(d.stylesByLanguage);
        if (d.artistsByLanguage) setArtistsByLanguage(d.artistsByLanguage);
        setApiConfigured(Boolean(d.apiConfigured));
      })
      .catch(() => {});
  }, []);

  const hindiBhaktiCount =
    stylesByLanguage['Hindi']?.find((s) => s.id === 'Bhakti')?.count ?? 0;
  const bhojpuriBhaktiCount =
    stylesByLanguage['Bhojpuri']?.find((s) => s.id === 'Bhakti')?.count ?? 0;
  const bhaktiCount = hindiBhaktiCount + bhojpuriBhaktiCount;

  const resolveLangGenrePatch = (
    langs: string[],
    styles: string[]
  ): Partial<YouTubeSessionConfig> => {
    const hasBhaktiCard = langs.includes('Bhakti');
    const hasHindiBhakti = styles.includes('Bhakti::Hindi Bhakti');
    const hasBhojpuriBhakti = styles.includes('Bhakti::Bhojpuri Bhakti');
    const hasBothBhakti = styles.includes('Bhakti::Hindi + Bhojpuri');

    const baseLangs = new Set(langs.filter((l) => l !== 'Bhakti'));
    if (hasBhaktiCard) {
      if (hasHindiBhakti && !hasBhojpuriBhakti && !hasBothBhakti) {
        baseLangs.add('Hindi');
      } else if (hasBhojpuriBhakti && !hasHindiBhakti && !hasBothBhakti) {
        baseLangs.add('Bhojpuri');
      } else {
        baseLangs.add('Hindi');
        baseLangs.add('Bhojpuri');
      }
      return {
        language: Array.from(baseLangs).join(',') || 'Hindi,Bhojpuri',
        genre: 'Bhakti',
        mood: 'Celebration',
        occasion: 'Festival',
      };
    }
    return {
      language: Array.from(baseLangs).join(',') || 'Hindi',
    };
  };

  const toggleLanguage = (langId: string) => {
    setSelectedLangs((prev) => {
      const exists = prev.includes(langId);
      const next = exists ? prev.filter((l) => l !== langId) : [...prev, langId];
      onUpdateConfig(resolveLangGenrePatch(next, selectedStyles));
      return next;
    });
  };

  const toggleStyle = (langId: string, styleId: string) => {
    const key = `${langId}::${styleId}`;
    setSelectedStyles((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      const latestStyleId = next.length > 0 ? next[next.length - 1].split('::')[1] : '';
      const mapped = STYLE_TO_GENRE_MOOD[latestStyleId];
      const langPatch = resolveLangGenrePatch(selectedLangs, next);
      if (mapped) {
        onUpdateConfig({ ...langPatch, genre: mapped.genre, mood: mapped.mood });
      } else {
        onUpdateConfig(langPatch);
      }
      return next;
    });
  };

  const toggleArtist = (artistName: string) => {
    setSelectedArtists((prev) => {
      const next = prev.includes(artistName)
        ? prev.filter((a) => a !== artistName)
        : [...prev, artistName];
      onUpdateConfig({ artists: next });
      return next;
    });
  };

  const availableArtists = useMemo(() => {
    const set = new Set<string>();
    const hasBhakti = selectedLangs.includes('Bhakti');
    if (hasBhakti && !artistQuery.trim()) {
      [
        'Gulshan Kumar',
        'Hariharan',
        'Anuradha Paudwal',
        'Pawan Singh',
        'Khesari Lal Yadav',
        'Kalpana',
        'Anu Dubey',
        'Ravindra Jain',
      ].forEach((a) => set.add(a));
    }

    const langsToScan = artistQuery.trim()
      ? Object.keys(artistsByLanguage)
      : selectedLangs.flatMap((l) => (l === 'Bhakti' ? ['Hindi', 'Bhojpuri'] : [l]));

    langsToScan.forEach((lang) => {
      const list = artistsByLanguage[lang] || [];
      list.forEach((a) => {
        if (a && a.length >= 2) set.add(a);
      });
    });

    const all = Array.from(set);
    const q = artistQuery.trim().toLowerCase();
    const filtered = q ? all.filter((a) => a.toLowerCase().includes(q)) : all;
    return filtered.slice(0, 36);
  }, [artistsByLanguage, selectedLangs, artistQuery]);

  const handleShaadiQuick = () => {
    const shaadiCfg: YouTubeSessionConfig = {
      ...config,
      language: 'Hindi,Punjabi,Rajasthani',
      genre: 'Wedding',
      mood: 'Celebration',
      occasion: 'Wedding',
      crowd: 'Large Party',
      energy: 'High',
      durationMinutes: 60,
      artists: [],
    };
    setSelectedLangs(['Hindi', 'Punjabi', 'Rajasthani']);
    onUpdateConfig(shaadiCfg);
    onBuildSet(shaadiCfg);
  };

  const handleBhaktiQuick = () => {
    const bhaktiCfg: YouTubeSessionConfig = {
      ...config,
      language: 'Hindi,Bhojpuri',
      genre: 'Bhakti',
      mood: 'Celebration',
      occasion: 'Festival',
      crowd: 'Family',
      energy: 'Medium',
      durationMinutes: 60,
      artists: [],
    };
    setSelectedLangs(['Bhakti']);
    setSelectedStyles([]);
    onUpdateConfig(bhaktiCfg);
    onBuildSet(bhaktiCfg);
  };

  const resetWizard = () => {
    setWizardStep(1);
    setSelectedStyles([]);
    setSelectedArtists([]);
    setArtistQuery('');
    onUpdateConfig({ artists: [] });
  };

  const canNext = wizardStep === 1 ? selectedLangs.length > 0 : true;

  const handleNext = () => {
    if (!canNext || isDiscovering) return;
    if (wizardStep < 5) {
      setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5);
    } else {
      const langGenrePatch = resolveLangGenrePatch(selectedLangs, selectedStyles);
      onBuildSet({
        ...config,
        ...langGenrePatch,
        artists: selectedArtists,
      });
    }
  };

  return (
    <div className={`mx-auto w-full max-w-[920px] ${embedded ? '' : 'py-4'}`}>
      {/* Top Right Header: X / 5 + Close X */}
      <div className="mb-3 flex items-center justify-end gap-3.5 font-display text-lg tracking-wide text-white/55">
        <span className="tabular-nums text-white/45">{wizardStep} / 5</span>

        {wizardStep > 1 && (
          <button
            type="button"
            onClick={resetWizard}
            aria-label="Reset set builder"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-white/60 transition hover:border-white/50 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* <- BACK link sits directly above headline on steps 2..5 */}
      {wizardStep > 1 && (
        <button
          type="button"
          onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
          className="mb-2 inline-block font-display text-sm tracking-wider text-white/55 hover:text-[#c8ff00]"
        >
          &larr; BACK
        </button>
      )}

      {/* STEP 1 / 5: WHAT ARE WE PLAYING? */}
      {wizardStep === 1 && (
        <div>
          <h2 className="font-display text-[46px] leading-[0.9] text-white uppercase sm:text-[74px]">
            WHAT ARE WE PLAYING?
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-base text-white/65">Pick every language the room wants.</p>
            <button
              type="button"
              onClick={handleBhaktiQuick}
              disabled={isDiscovering}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ff9900]/75 bg-[#ff9900]/15 px-4 py-1.5 font-display text-sm tracking-wide text-[#ffb84d] shadow-[0_0_20px_rgba(255,153,0,0.28)] transition hover:bg-[#ff9900] hover:text-[#070707]"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              BHAKTI (HINDI + BHOJPURI) &rarr;
            </button>
            <button
              type="button"
              onClick={handleShaadiQuick}
              disabled={isDiscovering}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff7a00] to-[#ff9900] px-4 py-1.5 font-display text-sm tracking-wide text-[#070707] shadow-[0_0_24px_rgba(255,136,0,0.45)] transition hover:brightness-110"
            >
              <Sun className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
              HAVING A SHAADI? &rarr;
            </button>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {WIZARD_LANGUAGES.map((lang) => {
              const active = selectedLangs.includes(lang.id);
              const trackCount =
                lang.id === 'Bhakti'
                  ? bhaktiCount > 0
                    ? bhaktiCount
                    : undefined
                  : counts[lang.id];
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => toggleLanguage(lang.id)}
                  className={`relative rounded-2xl border-2 px-6 py-5 text-left transition ${
                    active
                      ? 'border-[#c8ff00] bg-[#c8ff00]/[0.06] shadow-[0_0_28px_rgba(200,255,0,0.16)]'
                      : 'border-white/15 bg-[#070707] hover:border-white/40'
                  }`}
                >
                  {lang.badge && (
                    <span className="absolute -top-3 right-4 -rotate-2 rounded-lg bg-[#c8ff00] px-2.5 py-0.5 font-display text-xs tracking-wide text-[#070707] shadow-[0_4px_14px_rgba(200,255,0,0.4)]">
                      • {lang.badge}
                    </span>
                  )}
                  <div className="font-display text-3xl text-white uppercase">{lang.label}</div>
                  <div className="mt-1 text-sm text-white/50">
                    {trackCount !== undefined
                      ? `${trackCount} ${trackCount === 1 ? 'song' : 'songs'} ready`
                      : apiConfigured
                        ? 'Live YouTube songs ready'
                        : 'Verified songs ready'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2 / 5: WHAT KIND? */}
      {wizardStep === 2 && (
        <div>
          <h2 className="font-display text-[46px] leading-[0.9] text-white uppercase sm:text-[74px]">
            WHAT KIND?
          </h2>
          <p className="mt-3 text-base text-white/65">
            Optional. Skip a language to take anything in it.
          </p>

          <div className="mt-6 space-y-6">
            {selectedLangs.map((langId) => {
              const items =
                langId === 'Bhakti'
                  ? [
                      { id: 'Hindi + Bhojpuri', label: 'HINDI + BHOJPURI', count: bhaktiCount },
                      { id: 'Hindi Bhakti', label: 'HINDI BHAKTI', count: hindiBhaktiCount },
                      { id: 'Bhojpuri Bhakti', label: 'BHOJPURI BHAKTI', count: bhojpuriBhaktiCount },
                    ]
                  : stylesByLanguage[langId] && stylesByLanguage[langId].length > 0
                    ? stylesByLanguage[langId]
                    : FALLBACK_STYLES;
              return (
                <div key={langId}>
                  <h3 className="mb-2.5 font-display text-base tracking-wider text-white/50 uppercase">
                    {langId}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {items.map((style) => {
                      const key = `${langId}::${style.id}`;
                      const active = selectedStyles.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleStyle(langId, style.id)}
                          className={`min-w-0 rounded-2xl border-2 px-3.5 py-3.5 text-left transition sm:px-5 sm:py-4 ${
                            active
                              ? 'border-[#c8ff00] bg-[#c8ff00]/[0.07] shadow-[0_0_24px_rgba(200,255,0,0.16)]'
                              : 'border-white/15 bg-[#070707] hover:border-white/40'
                          }`}
                        >
                          <div className="break-words font-display text-xl leading-tight text-white uppercase sm:text-2xl">
                            {style.label}
                          </div>
                          {style.count > 0 && (
                            <div className="mt-1 text-xs text-white/50">{style.count} ready</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3 / 5: WHO'S ON THE GUEST LIST? */}
      {wizardStep === 3 && (
        <div>
          <h2 className="font-display text-[46px] leading-[0.9] text-white uppercase sm:text-[74px]">
            WHO&apos;S ON THE GUEST LIST?
          </h2>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-base text-white/65">
              Optional. Pick the artists you love: most of the set will be theirs.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedArtists([]);
                onUpdateConfig({ artists: [] });
                setWizardStep(4);
              }}
              className="rounded-full border border-[#c8ff00]/80 px-4 py-1.5 font-display text-sm tracking-wide text-[#c8ff00] transition hover:bg-[#c8ff00] hover:text-[#070707]"
            >
              SKIP · SURPRISE ME &rarr;
            </button>
          </div>

          <div className="mt-6">
            <label htmlFor="guest-list-search" className="sr-only">
              Find any artist
            </label>
            <input
              id="guest-list-search"
              type="text"
              value={artistQuery}
              onChange={(e) => setArtistQuery(e.target.value)}
              placeholder="Find any artist"
              className="w-full max-w-md rounded-xl border border-white/15 bg-[#070707] px-4 py-3 text-sm text-white placeholder-white/40 outline-none transition focus:border-[#c8ff00]"
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {availableArtists.length === 0 ? (
              <p className="text-sm text-white/50">No matching artists in catalog.</p>
            ) : (
              availableArtists.map((artistName) => {
                const active = selectedArtists.includes(artistName);
                return (
                  <button
                    key={artistName}
                    type="button"
                    onClick={() => toggleArtist(artistName)}
                    className={`rounded-full border px-5 py-2 font-display text-lg tracking-wide uppercase transition ${
                      active
                        ? 'border-[#c8ff00] bg-[#c8ff00] text-[#070707]'
                        : 'border-white/15 bg-[#070707] text-white hover:border-white/45'
                    }`}
                  >
                    {artistName}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* STEP 4 / 5: WHERE IN THE NIGHT ARE WE? */}
      {wizardStep === 4 && (
        <div>
          <h2 className="font-display text-[46px] leading-[0.9] text-white uppercase sm:text-[74px]">
            WHERE IN THE NIGHT ARE WE?
          </h2>

          <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {NIGHT_PHASES.map((phase) => {
              const active = config.energy === phase.id;
              return (
                <button
                  key={phase.label}
                  type="button"
                  onClick={() => onUpdateConfig({ energy: phase.id })}
                  className={`rounded-2xl border-2 px-6 py-5 text-left transition ${
                    active
                      ? 'border-[#c8ff00] bg-[#c8ff00]/[0.06] shadow-[0_0_28px_rgba(200,255,0,0.16)]'
                      : 'border-white/15 bg-[#070707] hover:border-white/40'
                  }`}
                >
                  <div className="font-display text-3xl text-white uppercase">{phase.label}</div>
                  <div className="mt-1 text-sm text-white/50">{phase.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 5 / 5: HOW MANY PEOPLE? */}
      {wizardStep === 5 && (
        <div>
          <h2 className="font-display text-[46px] leading-[0.9] text-white uppercase sm:text-[74px]">
            HOW MANY PEOPLE?
          </h2>

          <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {CROWD_OPTIONS.map((c) => {
              const active = config.crowd === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdateConfig({ crowd: c.id })}
                  className={`rounded-2xl border-2 px-6 py-5 text-left transition ${
                    active
                      ? 'border-[#c8ff00] bg-[#c8ff00]/[0.06] shadow-[0_0_28px_rgba(200,255,0,0.16)]'
                      : 'border-white/15 bg-[#070707] hover:border-white/40'
                  }`}
                >
                  <div className="font-display text-3xl text-white uppercase">{c.label}</div>
                  <div className="mt-1 text-sm text-white/50">{c.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {discoverError && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
        >
          {discoverError}
        </p>
      )}

      {/* Floating Bottom-Right CTA matching NAUX wizard */}
      <div className="mt-8 flex items-center justify-end">
        <button
          type="button"
          disabled={!canNext || isDiscovering}
          onClick={handleNext}
          className={`min-h-[62px] rounded-2xl px-10 font-display text-3xl tracking-wide transition ${
            canNext && !isDiscovering
              ? 'bg-[#c8ff00] text-[#070707] shadow-[0_8px_32px_rgba(200,255,0,0.22)] hover:brightness-110'
              : 'bg-[#3a4500] text-[#070707]/60'
          }`}
        >
          {isDiscovering
            ? 'BUILDING...'
            : wizardStep < 5
              ? 'NEXT →'
              : 'BUILD SET →'}
        </button>
      </div>
    </div>
  );
};
