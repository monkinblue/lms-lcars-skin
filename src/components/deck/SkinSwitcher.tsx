import React, { useEffect, useState } from 'react';
import { ExternalLink, Layers, RefreshCw } from 'lucide-react';
import { useLms } from '@/state';

interface KnownSkinSpec {
  id: string;
  path: string;
  name: string;
  subtitle: string;
  accent: string;
  isCurrent?: boolean;
}

const KNOWN_SKINS: readonly KnownSkinSpec[] = [
  {
    id: 'lcars',
    path: '/lcars/',
    name: 'LCARS 47 (TNG)',
    subtitle: 'Enterprise-D Mainframe Deck',
    accent: 'var(--lcars-gold)',
    isCurrent: true,
  },
  {
    id: 'muthur',
    path: '/muthur/',
    name: 'MU/TH/UR 6000',
    subtitle: 'Nostromo CRT Terminal',
    accent: 'var(--lcars-cyan)',
  },
  {
    id: 'hifi',
    path: '/hifi/',
    name: 'HI-FI STUDIO',
    subtitle: 'Analog VU Reference Deck',
    accent: 'var(--lcars-peach)',
  },
  {
    id: 'apollo',
    path: '/apollo/',
    name: 'APOLLO DSKY',
    subtitle: 'Guidance Computer Console',
    accent: 'var(--lcars-lavender)',
  },
  {
    id: 'material',
    path: '/material/',
    name: 'MATERIAL SKIN',
    subtitle: 'LMS Standard Responsive UI',
    accent: 'var(--lcars-periwinkle)',
  },
];

// Cached HEAD probe results so reopening Settings never re-probes the server
let cachedAvailability: Record<string, boolean> | null = null;
let inflightProbe: Promise<Record<string, boolean>> | null = null;

async function probeSingleSkin(path: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(path, {
      method: 'HEAD',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    // Guard against Vite dev SPA fallback returning 200 HTML for unknown paths when running standalone
    const ct = res.headers.get('content-type') ?? '';
    return res.status >= 200 && res.status < 400 && (ct === '' || ct.includes('html') || ct.includes('text'));
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function probeInstalledSkins(force = false): Promise<Record<string, boolean>> {
  if (!force && cachedAvailability) {
    return cachedAvailability;
  }
  if (!force && inflightProbe) {
    return inflightProbe;
  }

  inflightProbe = (async () => {
    const entries = await Promise.all(
      KNOWN_SKINS.map(async (skin) => {
        if (skin.isCurrent) return [skin.id, true] as const;
        const ok = await probeSingleSkin(skin.path);
        return [skin.id, ok] as const;
      }),
    );
    const map = Object.fromEntries(entries);
    cachedAvailability = map;
    inflightProbe = null;
    return map;
  })();

  return inflightProbe;
}

export function buildSkinHref(path: string, activePlayerId: string | null): string {
  if (!activePlayerId) return path;
  return `${path}?player=${encodeURIComponent(activePlayerId)}`;
}

export const SkinSwitcher: React.FC = () => {
  const { activePlayerId, isDemoMode, triggerChirp } = useLms();
  const [availability, setAvailability] = useState<Record<string, boolean> | null>(
    () => cachedAvailability,
  );
  const [probing, setProbing] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    if (cachedAvailability) {
      setAvailability(cachedAvailability);
      return;
    }
    setProbing(true);
    void probeInstalledSkins(false)
      .then((res) => {
        if (!cancelled) setAvailability(res);
      })
      .finally(() => {
        if (!cancelled) setProbing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = () => {
    triggerChirp('tap');
    setProbing(true);
    void probeInstalledSkins(true)
      .then((res) => setAvailability(res))
      .finally(() => setProbing(false));
  };

  const detectedSkins = KNOWN_SKINS.filter((skin) =>
    skin.isCurrent ? true : Boolean(availability?.[skin.id]),
  );

  return (
    <section aria-label="Installed LMS Skin Quick-Switcher">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="lcars-display flex items-center gap-1.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
          <Layers className="h-4 w-4 text-[var(--lcars-cyan)]" aria-hidden="true" />
          06 // INSTALLED LMS SKIN QUICK-SWITCHER
        </h2>
        <button
          type="button"
          disabled={probing}
          onClick={handleRefresh}
          className="lcars-pill lcars-pill-outline inline-flex min-h-[28px] items-center gap-1 px-2.5 text-[10px] font-bold tracking-[0.08em]"
        >
          <RefreshCw className={`h-3 w-3 ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{probing ? 'PROBING...' : 'RE-SCAN'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5">
        <p className="mb-2.5 text-xs text-[var(--lcars-text-muted)]">
          Switch directly to other web skins installed on this LMS server while preserving your active deck selection
          {activePlayerId ? (
            <>
              {' '}
              (<code className="lcars-mono text-[var(--lcars-cyan)]">?player={activePlayerId}</code>)
            </>
          ) : null}
          .
        </p>

        {probing && !availability ? (
          <p className="lcars-mono py-2 text-xs uppercase tracking-[0.14em] text-[var(--lcars-cyan)]">
            PROBING LOCAL LMS SKIN ENDPOINTS...
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {detectedSkins.map((skin) => {
              if (skin.isCurrent) {
                return (
                  <div
                    key={skin.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--lcars-gold)] bg-[#141c2c] px-3 py-2.5"
                    style={{ borderLeft: `5px solid ${skin.accent}` }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="lcars-display truncate text-sm font-bold tracking-[0.06em] text-[var(--lcars-text)]">
                        {skin.name}
                      </p>
                      <p className="lcars-mono truncate text-[10px] text-[var(--lcars-text-muted)]">
                        {skin.path} · {skin.subtitle}
                      </p>
                    </div>
                    <span className="lcars-badge lcars-badge-gold shrink-0">ACTIVE</span>
                  </div>
                );
              }

              const href = buildSkinHref(skin.path, isDemoMode ? null : activePlayerId);
              return (
                <a
                  key={skin.id}
                  href={href}
                  onClick={() => triggerChirp('engage')}
                  className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2.5 transition-colors hover:border-[var(--lcars-cyan)] hover:bg-[#0b1523]"
                  style={{ borderLeft: `5px solid ${skin.accent}` }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="lcars-display truncate text-sm font-bold tracking-[0.06em] text-[var(--lcars-text)] group-hover:text-[var(--lcars-cyan)]">
                      {skin.name}
                    </p>
                    <p className="lcars-mono truncate text-[10px] text-[var(--lcars-text-muted)]">
                      {skin.path} · {skin.subtitle}
                    </p>
                  </div>
                  <span className="lcars-pill lcars-pill-outline inline-flex min-h-[28px] shrink-0 items-center gap-1 px-2.5 text-[10px] font-bold">
                    <span>OPEN</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </span>
                </a>
              );
            })}
          </div>
        )}

        {availability && detectedSkins.length <= 1 && (
          <p className="lcars-mono mt-2.5 text-[11px] text-[var(--lcars-text-muted)]">
            No additional companion LMS skins detected at /muthur/, /hifi/, /apollo/, or /material/.
          </p>
        )}
      </div>
    </section>
  );
};
