import React, { useEffect, useState } from 'react';

export interface LcarsArtworkProps {
  src?: string;
  alt: string;
  badge?: string;
  className?: string;
}

const FALLBACK_EMBLEM_SRC = './html/assets/lcars-emblem-crest.jpg';

export const LcarsArtwork: React.FC<LcarsArtworkProps> = ({
  src,
  alt,
  badge,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const trimmedSrc = src?.trim() ?? '';
  const useFallback = !trimmedSrc || imgFailed;
  const resolvedSrc = useFallback ? FALLBACK_EMBLEM_SRC : trimmedSrc;

  return (
    <div
      className={`relative aspect-square shrink-0 overflow-hidden rounded-xl border border-[var(--lcars-border)] bg-black ${className}`}
    >
      {/* Left Okuda vertical accent bracket */}
      <span
        className="pointer-events-none absolute top-2 bottom-2 left-0 z-10 w-[4px] rounded-r-full"
        style={{ backgroundColor: 'var(--lcars-peach)' }}
        aria-hidden="true"
      />
      {/* Top-right Okuda corner micro-cap */}
      <span
        className="pointer-events-none absolute top-0 right-2.5 z-10 h-[3px] w-7 rounded-b-full"
        style={{ backgroundColor: 'var(--lcars-cyan)' }}
        aria-hidden="true"
      />

      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!useFallback) {
            setImgFailed(true);
          }
        }}
        className={`block h-full w-full ${
          useFallback ? 'object-contain p-1.5' : 'object-cover'
        }`}
      />

      {badge && (
        <span className="lcars-mono pointer-events-none absolute right-1.5 bottom-1.5 z-10 whitespace-nowrap rounded-full border border-[var(--lcars-gold)] bg-black/88 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--lcars-gold)] uppercase shadow">
          {badge}
        </span>
      )}
    </div>
  );
};
