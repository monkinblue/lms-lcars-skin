import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  FolderOpen,
  ListPlus,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { LcarsArtwork } from '@/components/lcars';
import type { XmlBrowserItem, XmlBrowserPage } from '@/lms/types';
import { useLms } from '@/state';

interface CrumbEntry {
  label: string;
  page: XmlBrowserPage;
}

export const SubspaceAppsSection: React.FC = () => {
  const {
    isDemoMode,
    getAppsAndRadios,
    browseXmlBrowser,
    executeXmlBrowserAction,
    isFavoriteUrl,
    toggleFavorite,
    triggerChirp,
  } = useLms();

  const [rootApps, setRootApps] = useState<XmlBrowserItem[]>([]);
  const [crumbs, setCrumbs] = useState<CrumbEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchInputs, setSearchInputs] = useState<Record<string, string>>({});
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  // Stale-request sequence guard prevents out-of-order responses overwriting newer views
  const reqSeqRef = useRef<number>(0);

  const loadRootApps = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const items = await getAppsAndRadios();
      if (seq === reqSeqRef.current) {
        setRootApps(items);
      }
    } catch (err) {
      if (seq === reqSeqRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [getAppsAndRadios]);

  // Only reset breadcrumb stack when data source mode changes — NEVER wipe on activePlayerId switch!
  useEffect(() => {
    setCrumbs([]);
    void loadRootApps();
  }, [loadRootApps, isDemoMode]);

  const activeCrumb = crumbs.length > 0 ? crumbs[crumbs.length - 1] : null;
  const activePage = activeCrumb?.page ?? null;

  const handleOpenRootApp = async (app: XmlBrowserItem) => {
    const seq = ++reqSeqRef.current;
    triggerChirp('nav');
    setLoading(true);
    setError(null);
    try {
      const page = await browseXmlBrowser(app.cmd, { start: 0, limit: 100 });
      if (seq === reqSeqRef.current) {
        setCrumbs([{ label: app.name, page }]);
      }
    } catch (err) {
      if (seq === reqSeqRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleOpenItem = async (item: XmlBrowserItem, searchTerm?: string) => {
    const seq = ++reqSeqRef.current;
    triggerChirp('nav');
    setLoading(true);
    setError(null);
    try {
      const nextPage = await executeXmlBrowserAction(item, 'go', searchTerm);
      if (seq === reqSeqRef.current && nextPage) {
        const label = searchTerm ? `${item.name}: "${searchTerm}"` : item.name;
        setCrumbs((prev) => [...prev, { label, page: nextPage }]);
      }
    } catch (err) {
      if (seq === reqSeqRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handlePlaybackAction = async (
    item: XmlBrowserItem,
    action: 'play' | 'insert' | 'add',
  ) => {
    triggerChirp(action === 'play' ? 'engage' : 'tap');
    setError(null);
    try {
      await executeXmlBrowserAction(item, action);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleLoadMore = async () => {
    if (!activePage || loadingMore) return;
    const nextOffset = activePage.items.length;
    if (nextOffset >= activePage.total) return;
    const seq = ++reqSeqRef.current;
    triggerChirp('tap');
    setLoadingMore(true);
    setError(null);
    try {
      // Replay exact Jive actionSpec + itemParams + commonParams on pagination
      const more = await browseXmlBrowser(activePage.cmd, {
        itemId: activePage.itemId,
        searchTerm: activePage.searchTerm,
        actionSpec: activePage.actionSpec,
        itemParams: activePage.itemParams,
        commonParams: activePage.commonParams,
        start: nextOffset,
        limit: 100,
      });
      if (seq !== reqSeqRef.current) return;
      setCrumbs((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          page: {
            ...last.page,
            items: [...last.page.items, ...more.items],
            total: more.total,
          },
        };
        return copy;
      });
    } catch (err) {
      if (seq === reqSeqRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoadingMore(false);
      }
    }
  };

  const handleRefresh = () => {
    triggerChirp('tap');
    if (crumbs.length === 0) {
      void loadRootApps();
      return;
    }
    if (!activePage) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    // Replay exact Jive actionSpec + itemParams + commonParams on refresh
    void browseXmlBrowser(activePage.cmd, {
      itemId: activePage.itemId,
      searchTerm: activePage.searchTerm,
      actionSpec: activePage.actionSpec,
      itemParams: activePage.itemParams,
      commonParams: activePage.commonParams,
      start: 0,
      limit: 100,
    })
      .then((refreshed) => {
        if (seq !== reqSeqRef.current) return;
        setCrumbs((prev) => {
          if (prev.length === 0) return prev;
          const copy = [...prev];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            page: refreshed,
          };
          return copy;
        });
      })
      .catch((err) => {
        if (seq === reqSeqRef.current) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2">
        <nav aria-label="Subspace XMLBrowser breadcrumbs" className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              reqSeqRef.current += 1;
              triggerChirp('nav');
              setCrumbs([]);
              setError(null);
            }}
            className={`lcars-pill min-h-[28px] px-3 text-[11px] font-bold tracking-[0.08em] ${
              crumbs.length === 0 ? 'lcars-pill-cyan' : 'lcars-pill-outline'
            }`}
          >
            SUBSPACE RELAYS
          </button>
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${index}`}>
                <ChevronRight
                  className="h-3.5 w-3.5 shrink-0 text-[var(--lcars-peach)]"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => {
                    reqSeqRef.current += 1;
                    triggerChirp('nav');
                    setCrumbs((prev) => prev.slice(0, index + 1));
                    setError(null);
                  }}
                  className={`lcars-pill min-h-[28px] max-w-[210px] truncate px-3 text-[11px] font-bold tracking-[0.06em] ${
                    isLast ? 'lcars-pill-gold' : 'lcars-pill-outline'
                  }`}
                >
                  {crumb.label}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleRefresh}
          className="lcars-pill lcars-pill-outline inline-flex min-h-[28px] items-center gap-1 px-3 text-[11px] font-bold tracking-[0.08em]"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>REFRESH</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--lcars-red)]/70 bg-[#1a080b] px-3.5 py-2.5 text-xs text-[var(--lcars-text)]"
        >
          <span className="lcars-mono font-bold text-[var(--lcars-red)]">SUBSPACE ERR: </span>
          {error}
        </div>
      )}

      {loading ? (
        <div className="lcars-panel p-8 text-center">
          <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-cyan)]">
            ESTABLISHING SUBSPACE XMLBROWSER CHANNEL...
          </p>
        </div>
      ) : !activePage ? (
        /* Root Apps & Radios Grid */
        rootApps.length === 0 ? (
          <div className="lcars-panel p-6 text-center text-xs text-[var(--lcars-text-muted)]">
            No installed LMS streaming apps or internet radio plugins reported.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {rootApps.map((app) => (
              <button
                key={`${app.kind}-${app.cmd}`}
                type="button"
                onClick={() => void handleOpenRootApp(app)}
                className="group flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] p-3 text-left transition-colors hover:border-[var(--lcars-cyan)] hover:bg-[#0b1523]"
              >
                <div className="h-12 w-12 shrink-0">
                  <LcarsArtwork
                    src={app.icon}
                    alt={`${app.name} icon`}
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`lcars-badge ${
                        app.kind === 'radio' ? 'lcars-badge-gold' : 'lcars-badge-cyan'
                      }`}
                    >
                      {app.kind === 'radio' ? 'RADIO' : 'APP'}
                    </span>
                    <span className="lcars-mono text-[10px] text-[var(--lcars-text-muted)]">
                      {app.cmd}
                    </span>
                  </div>
                  <p className="lcars-display mt-1 truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)] group-hover:text-[var(--lcars-cyan)]">
                    {app.name}
                  </p>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--lcars-peach)]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        )
      ) : (
        /* Active Recursive XMLBrowser Page */
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="lcars-display text-base font-bold uppercase tracking-[0.08em] text-[var(--lcars-gold)]">
              {activePage.title}
            </h3>
            <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
              {activePage.items.length} OF {activePage.total} ENTRIES
            </span>
          </div>

          {activePage.items.length === 0 ? (
            <div className="lcars-panel p-6 text-center text-xs text-[var(--lcars-text-muted)]">
              Subspace query returned zero entries.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {activePage.items.map((item, idx) => {
                const rowKey = `${activePage.cmd}-${item.id}-${idx}`;
                const searchVal = searchInputs[rowKey] ?? '';

                if (item.isSearch) {
                  return (
                    <form
                      key={rowKey}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const term = searchVal.trim();
                        if (!term) return;
                        void handleOpenItem(item, term);
                      }}
                      className="flex flex-col gap-2 rounded-2xl border border-[var(--lcars-cyan)]/45 bg-[#06101c] p-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Search
                          className="h-4 w-4 shrink-0 text-[var(--lcars-cyan)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <label
                            htmlFor={`xml-search-${rowKey}`}
                            className="lcars-display block text-xs font-bold uppercase tracking-[0.1em] text-[var(--lcars-cyan)]"
                          >
                            {item.name}
                          </label>
                          <input
                            id={`xml-search-${rowKey}`}
                            type="text"
                            value={searchVal}
                            onChange={(e) =>
                              setSearchInputs((prev) => ({
                                ...prev,
                                [rowKey]: e.target.value,
                              }))
                            }
                            placeholder={item.inputPrompt ?? `Search ${activePage.title}...`}
                            className="lcars-input mt-1 w-full rounded-xl px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={!searchVal.trim()}
                        className="lcars-pill lcars-pill-cyan min-h-[36px] shrink-0 px-4 text-xs font-bold tracking-[0.08em]"
                      >
                        SCAN SUBSPACE
                      </button>
                    </form>
                  );
                }

                const canOpen = item.hasItems && item.goAction !== 'play';
                const canPlay = item.isAudio || item.goAction === 'play' || Boolean(item.actions?.play);
                const isFav = isFavoriteUrl(item.url);

                return (
                  <div
                    key={rowKey}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3 py-2.5 transition-colors hover:border-[var(--lcars-peach)]/65"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {item.icon ? (
                        <div className="h-10 w-10 shrink-0">
                          <LcarsArtwork
                            src={item.icon}
                            alt={item.name}
                            className="h-full w-full"
                          />
                        </div>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--lcars-border)] bg-[#0b111d] text-[var(--lcars-peach)]"
                        >
                          {canOpen ? (
                            <FolderOpen className="h-4 w-4" />
                          ) : (
                            <Radio className="h-4 w-4" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--lcars-text)]">
                          {item.name}
                        </p>
                        {item.subtitle && (
                          <p className="truncate text-xs text-[var(--lcars-text-muted)]">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.url && (
                        <button
                          type="button"
                          aria-pressed={isFav}
                          aria-label={
                            isFav
                              ? `Remove ${item.name} from favorites`
                              : `Save ${item.name} to favorites`
                          }
                          onClick={() => {
                            triggerChirp('confirm');
                            void toggleFavorite({
                              url: item.url,
                              title: item.name,
                              type: item.type || 'audio',
                              icon: item.icon,
                            });
                          }}
                          className={`lcars-pill inline-flex min-h-[32px] items-center justify-center px-2.5 ${
                            isFav ? 'lcars-pill-gold' : 'lcars-pill-outline'
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                      {canPlay && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePlaybackAction(item, 'play')}
                            className="lcars-pill lcars-pill-gold inline-flex min-h-[32px] items-center gap-1 px-3 text-[11px] font-bold tracking-[0.06em]"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>PLAY</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePlaybackAction(item, 'insert')}
                            className="lcars-pill lcars-pill-outline inline-flex min-h-[32px] items-center gap-1 px-2.5 text-[11px] font-bold tracking-[0.06em]"
                            title="Play next"
                          >
                            <ListPlus className="h-3 w-3" aria-hidden="true" />
                            <span>NEXT</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePlaybackAction(item, 'add')}
                            className="lcars-pill lcars-pill-outline inline-flex min-h-[32px] items-center gap-1 px-2.5 text-[11px] font-bold tracking-[0.06em]"
                            title="Append to sequence"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>ADD</span>
                          </button>
                        </>
                      )}
                      {canOpen && (
                        <button
                          type="button"
                          onClick={() => void handleOpenItem(item)}
                          className="lcars-pill lcars-pill-cyan inline-flex min-h-[32px] items-center gap-1 px-3 text-[11px] font-bold tracking-[0.06em]"
                        >
                          <span>OPEN</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activePage.items.length < activePage.total && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="lcars-pill lcars-pill-peach min-h-[36px] px-5 text-xs font-bold tracking-[0.08em]"
              >
                {loadingMore
                  ? 'LOADING MORE...'
                  : `LOAD MORE (${activePage.items.length} / ${activePage.total})`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
