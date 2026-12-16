import {
  parseCliCommand,
  type LmsRpcCommand,
  type ParseCliOptions,
  type RawCliExecutionResult,
  type RawRecord,
} from './jsonRpc';
import {
  computeQueueWindowStart,
  type LmsApi,
  type XmlBrowserBrowseOptions,
} from './lmsApi';
import { buildAudioTelemetry } from './seekInterpolation';
import type {
  Album,
  AlbumQueryOptions,
  Artist,
  Favorite,
  Genre,
  MusicFolderItem,
  PagedResult,
  PlaybackAction,
  PlaybackStatus,
  Player,
  PlayerAudioPrefs,
  Playlist,
  QueueCommand,
  RepeatMode,
  RescanProgress,
  SearchResults,
  ServerStatus,
  ShuffleMode,
  Track,
  XmlBrowserActionKind,
  XmlBrowserItem,
  XmlBrowserPage,
} from './types';

import { DEMO_INITIAL_PLAYER_ID } from './queryParams';
export { DEMO_INITIAL_PLAYER_ID, isDemoQueryParamEnabled } from './queryParams';

// ----------------------------------------------------------------------------
// Bespoke Okuda Geometric LCARS Album & Subspace Relay SVGs (Zero External URLs)
// ----------------------------------------------------------------------------

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const COVERS = {
  tngSuite: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M16 54 Q16 16 54 16 H184 V42 H68 Q52 42 52 58 V156 H16 Z" fill="#ff9900"/>` +
      `<rect x="190" y="16" width="94" height="26" rx="13" fill="#99ccff"/>` +
      `<rect x="16" y="162" width="36" height="58" rx="4" fill="#cc99cc"/>` +
      `<rect x="16" y="226" width="36" height="58" rx="14" fill="#ffaa66"/>` +
      `<ellipse cx="174" cy="140" rx="86" ry="50" fill="none" stroke="#ff9900" stroke-width="2.5"/>` +
      `<ellipse cx="174" cy="140" rx="56" ry="30" fill="#1b1409" stroke="#ffcc66" stroke-width="1.5"/>` +
      `<path d="M174 88 L206 184 L174 160 L142 184 Z" fill="#ffcc66" opacity="0.92"/>` +
      `<rect x="64" y="212" width="220" height="4" fill="#cc99cc"/>` +
      `<text x="64" y="236" fill="#ff9900" font-family="sans-serif" font-size="13.5" font-weight="700" letter-spacing="0.7">TNG // MAIN TITLE SUITE</text>` +
      `<text x="64" y="256" fill="#99ccff" font-family="sans-serif" font-size="11.5" font-weight="600" letter-spacing="1.4">JERRY GOLDSMITH</text>` +
      `<text x="64" y="276" fill="#ffaa66" font-family="monospace" font-size="9.2">NCC-1701-D · 24-BIT / 192 KHZ FLAC</text>` +
      `</svg>`,
  ),
  innerLight: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<defs><radialGradient id="kataan" cx="55%" cy="42%" r="58%"><stop offset="0%" stop-color="#ffaa44" stop-opacity="0.45"/><stop offset="55%" stop-color="#5c2a12" stop-opacity="0.35"/><stop offset="100%" stop-color="#000000"/></radialGradient></defs>` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<rect width="300" height="300" fill="url(#kataan)"/>` +
      `<path d="M16 16 H48 V224 Q48 242 66 242 H284 V276 H52 Q16 276 16 240 Z" fill="#ffaa66"/>` +
      `<rect x="64" y="18" width="120" height="14" rx="7" fill="#ffcc66"/>` +
      `<rect x="192" y="18" width="92" height="14" rx="7" fill="#cc99cc"/>` +
      `<circle cx="176" cy="126" r="56" fill="none" stroke="#ffcc66" stroke-width="2"/>` +
      `<circle cx="176" cy="126" r="36" fill="none" stroke="#ff9900" stroke-width="1.5" stroke-dasharray="6 4"/>` +
      `<rect x="96" y="118" width="164" height="16" rx="8" fill="#e5c799" stroke="#ff9900" stroke-width="1.5"/>` +
      `<circle cx="132" cy="126" r="3.5" fill="#1a120a"/>` +
      `<circle cx="152" cy="126" r="3.5" fill="#1a120a"/>` +
      `<circle cx="172" cy="126" r="3.5" fill="#1a120a"/>` +
      `<circle cx="192" cy="126" r="3.5" fill="#1a120a"/>` +
      `<circle cx="212" cy="126" r="3.5" fill="#1a120a"/>` +
      `<text x="64" y="206" fill="#ffcc66" font-family="sans-serif" font-size="15.5" font-weight="700" letter-spacing="1.6">THE INNER LIGHT</text>` +
      `<text x="64" y="226" fill="#cc99cc" font-family="sans-serif" font-size="10" font-weight="600" letter-spacing="0.5">JAY CHATTAWAY · RESSIKAN FLUTE</text>` +
      `<text x="68" y="263" fill="#000000" font-family="monospace" font-size="9" font-weight="700">LCARS 47-521 · 24-BIT / 96 KHZ FLAC</text>` +
      `</svg>`,
  ),
  tenForward: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M16 50 Q16 16 50 16 H284 V40 H62 Q48 40 48 54 V120 H16 Z" fill="#cc99cc"/>` +
      `<rect x="16" y="128" width="32" height="72" rx="4" fill="#99ccff"/>` +
      `<rect x="16" y="208" width="32" height="76" rx="14" fill="#ff9900"/>` +
      `<path d="M68 96 Q176 58 282 96 L282 184 Q176 164 68 184 Z" fill="#0a1628" stroke="#99ccff" stroke-width="2"/>` +
      `<line x1="122" y1="80" x2="122" y2="176" stroke="#cc99cc" stroke-width="1.5" opacity="0.65"/>` +
      `<line x1="176" y1="74" x2="176" y2="173" stroke="#cc99cc" stroke-width="1.5" opacity="0.65"/>` +
      `<line x1="230" y1="80" x2="230" y2="176" stroke="#cc99cc" stroke-width="1.5" opacity="0.65"/>` +
      `<circle cx="104" cy="118" r="2" fill="#ffcc66"/><circle cx="152" cy="108" r="2.5" fill="#ffffff"/>` +
      `<circle cx="206" cy="124" r="2" fill="#99ccff"/><circle cx="256" cy="112" r="2" fill="#ffcc66"/>` +
      `<rect x="72" y="196" width="18" height="24" rx="4" fill="#ff9900"/>` +
      `<rect x="96" y="188" width="18" height="32" rx="4" fill="#ffcc66"/>` +
      `<rect x="120" y="198" width="18" height="22" rx="4" fill="#cc99cc"/>` +
      `<text x="64" y="246" fill="#ffcc66" font-family="sans-serif" font-size="11.5" font-weight="700" letter-spacing="0.45">TEN FORWARD LATE NIGHT JAZZ</text>` +
      `<text x="64" y="264" fill="#99ccff" font-family="sans-serif" font-size="10.5" font-weight="600" letter-spacing="0.7">WILLIAM T. RIKER QUARTET</text>` +
      `<text x="64" y="282" fill="#cc99cc" font-family="monospace" font-size="9.2">DECK 10 FORWARD · 24-BIT / 96 KHZ</text>` +
      `</svg>`,
  ),
  holodeck47: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#050505"/>` +
      `<g stroke="#ffcc33" stroke-width="1" opacity="0.45">` +
      `<line x1="60" y1="20" x2="60" y2="220"/><line x1="100" y1="20" x2="100" y2="220"/>` +
      `<line x1="140" y1="20" x2="140" y2="220"/><line x1="180" y1="20" x2="180" y2="220"/>` +
      `<line x1="220" y1="20" x2="220" y2="220"/><line x1="260" y1="20" x2="260" y2="220"/>` +
      `<line x1="60" y1="50" x2="280" y2="50"/><line x1="60" y1="90" x2="280" y2="90"/>` +
      `<line x1="60" y1="130" x2="280" y2="130"/><line x1="60" y1="170" x2="280" y2="170"/>` +
      `<line x1="60" y1="210" x2="280" y2="210"/>` +
      `</g>` +
      `<path d="M16 16 H48 V264 Q48 284 68 284 H156 V258 H64 Q56 258 56 250 V16 Z" fill="#ffcc66"/>` +
      `<rect x="164" y="258" width="120" height="26" rx="13" fill="#ff9900"/>` +
      `<rect x="108" y="66" width="124" height="124" rx="10" fill="#000000" fill-opacity="0.72" stroke="#ffcc66" stroke-width="2.5"/>` +
      `<text x="170" y="140" text-anchor="middle" fill="#ffcc66" font-family="monospace" font-size="52" font-weight="700">47</text>` +
      `<text x="170" y="168" text-anchor="middle" fill="#ffaa66" font-family="sans-serif" font-size="10" letter-spacing="1.8">HOLODECK NOIR</text>` +
      `<text x="64" y="238" fill="#ffcc66" font-family="sans-serif" font-size="10" font-weight="700" letter-spacing="0.35">DIXON HILL NOIR · DATA ENSEMBLE</text>` +
      `<text x="224" y="275" text-anchor="middle" fill="#000000" font-family="monospace" font-size="9.2" font-weight="700">24-BIT / 88.2 KHZ</text>` +
      `</svg>`,
  ),
  firstContact: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M284 52 Q284 16 248 16 H112 V42 H234 Q250 42 250 58 V174 H284 Z" fill="#99ccff"/>` +
      `<rect x="16" y="16" width="88" height="26" rx="13" fill="#6688cc"/>` +
      `<rect x="250" y="182" width="34" height="102" rx="14" fill="#cc99cc"/>` +
      `<circle cx="132" cy="142" r="76" fill="none" stroke="#6688cc" stroke-width="2"/>` +
      `<circle cx="132" cy="142" r="52" fill="#0a162c" stroke="#99ccff" stroke-width="2"/>` +
      `<path d="M56 142 H208" stroke="#99ccff" stroke-width="1.5" opacity="0.7"/>` +
      `<path d="M132 66 V218" stroke="#99ccff" stroke-width="1.5" opacity="0.7"/>` +
      `<polygon points="132,96 164,174 132,154 100,174" fill="#99ccff"/>` +
      `<text x="18" y="246" fill="#99ccff" font-family="sans-serif" font-size="15.5" font-weight="700" letter-spacing="1.6">FIRST CONTACT</text>` +
      `<text x="18" y="264" fill="#cc99cc" font-family="sans-serif" font-size="9.2" font-weight="600" letter-spacing="0.25">JERRY GOLDSMITH · ORCHESTRAL SCORE</text>` +
      `<text x="18" y="282" fill="#6688cc" font-family="monospace" font-size="9.2">SOVEREIGN CLASS · 24-BIT / 192 KHZ</text>` +
      `</svg>`,
  ),
  subspaceHarmonics: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M16 52 Q16 16 52 16 H148 V40 H62 Q48 40 48 54 V246 Q48 260 62 260 H148 V284 H52 Q16 284 16 248 Z" fill="#9999ff"/>` +
      `<rect x="156" y="16" width="128" height="24" rx="12" fill="#ff9966"/>` +
      `<rect x="156" y="260" width="128" height="24" rx="12" fill="#99ccff"/>` +
      `<path d="M68 150 Q106 86 144 150 T220 150 T282 150" fill="none" stroke="#99ccff" stroke-width="3"/>` +
      `<path d="M68 150 Q106 112 144 150 T220 150 T282 150" fill="none" stroke="#ff9900" stroke-width="2" opacity="0.85"/>` +
      `<circle cx="144" cy="150" r="6" fill="#ffcc66"/>` +
      `<circle cx="220" cy="150" r="6" fill="#99ccff"/>` +
      `<text x="66" y="218" fill="#ff9966" font-family="sans-serif" font-size="13.5" font-weight="700" letter-spacing="0.7">SUBSPACE HARMONICS IV</text>` +
      `<text x="66" y="238" fill="#99ccff" font-family="sans-serif" font-size="10.8" font-weight="600" letter-spacing="1.1">STELLAR CARTOGRAPHY</text>` +
      `<text x="220" y="276" text-anchor="middle" fill="#000000" font-family="monospace" font-size="9" font-weight="700">24-BIT / 96 KHZ FLAC</text>` +
      `</svg>`,
  ),
  subspaceGold: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M18 54 Q18 18 54 18 H282 V46 H64 Q48 46 48 62 V282 H18 Z" fill="#ff9900"/>` +
      `<circle cx="174" cy="156" r="66" fill="none" stroke="#ffcc66" stroke-width="2.5"/>` +
      `<circle cx="174" cy="156" r="40" fill="none" stroke="#ff9900" stroke-width="2"/>` +
      `<circle cx="174" cy="156" r="12" fill="#ffcc66"/>` +
      `<text x="174" y="254" text-anchor="middle" fill="#ffcc66" font-family="monospace" font-size="13" font-weight="700">SUBSPACE RELAY // FLAC</text>` +
      `</svg>`,
  ),
  subspaceCyan: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#000000"/>` +
      `<path d="M18 54 Q18 18 54 18 H282 V46 H64 Q48 46 48 62 V282 H18 Z" fill="#99ccff"/>` +
      `<path d="M78 164 Q126 100 174 164 T270 164" fill="none" stroke="#99ccff" stroke-width="3.5"/>` +
      `<path d="M78 164 Q126 124 174 164 T270 164" fill="none" stroke="#cc99cc" stroke-width="2"/>` +
      `<text x="174" y="254" text-anchor="middle" fill="#99ccff" font-family="monospace" font-size="13" font-weight="700">SUBSPACE COMMS ARRAY</text>` +
      `</svg>`,
  ),
};

function makeTrack(input: {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  genre: string;
  year: number;
  trackNumber: number;
  duration: number;
  artworkUrl: string;
  type?: string;
  bitrate?: string;
  sampleRate?: number;
  sampleSize?: number;
  remote?: boolean;
  url?: string;
}): Track {
  const type = input.type ?? 'flc';
  const bitrate = input.bitrate ?? '2980kbps';
  const sampleRate = input.sampleRate ?? 96000;
  const sampleSize = input.sampleSize ?? 24;
  return {
    id: input.id,
    title: input.title,
    artist: input.artist,
    artistId: input.artistId,
    album: input.album,
    albumId: input.albumId,
    genre: input.genre,
    year: input.year,
    trackNumber: input.trackNumber,
    discNumber: 1,
    duration: input.duration,
    coverId: input.albumId,
    artworkUrl: input.artworkUrl,
    type,
    bitrate,
    sampleRate,
    sampleSize,
    remote: input.remote ?? false,
    url: input.url ?? `file:///lcars/archive/${input.albumId}/${input.id}.${type}`,
    telemetry: buildAudioTelemetry({
      type,
      bitrate,
      sampleRate,
      sampleSize,
      duration: input.duration,
      remote: input.remote,
    }),
  };
}

const DEMO_ALBUMS: Album[] = [
  {
    id: 'alb-1',
    title: 'Star Trek: The Next Generation — Main Title Suite',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    year: 1987,
    artworkTrackId: 'alb-1',
    artworkUrl: COVERS.tngSuite,
    trackCount: 4,
  },
  {
    id: 'alb-2',
    title: 'The Inner Light — Ressikan Flute Symphony',
    artist: 'Jay Chattaway',
    artistId: 'art-2',
    year: 1992,
    artworkTrackId: 'alb-2',
    artworkUrl: COVERS.innerLight,
    trackCount: 4,
  },
  {
    id: 'alb-3',
    title: 'Ten Forward Late Night Jazz',
    artist: 'William T. Riker Quartet',
    artistId: 'art-3',
    year: 2368,
    artworkTrackId: 'alb-3',
    artworkUrl: COVERS.tenForward,
    trackCount: 4,
  },
  {
    id: 'alb-4',
    title: 'Holodeck Program 47: Dixon Hill Noir',
    artist: 'Data Chamber Ensemble',
    artistId: 'art-4',
    year: 2366,
    artworkTrackId: 'alb-4',
    artworkUrl: COVERS.holodeck47,
    trackCount: 4,
  },
  {
    id: 'alb-5',
    title: 'First Contact — Orchestral Score',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    year: 1996,
    artworkTrackId: 'alb-5',
    artworkUrl: COVERS.firstContact,
    trackCount: 4,
  },
  {
    id: 'alb-6',
    title: 'Subspace Harmonics Vol. IV',
    artist: 'Stellar Cartography',
    artistId: 'art-5',
    year: 2370,
    artworkTrackId: 'alb-6',
    artworkUrl: COVERS.subspaceHarmonics,
    trackCount: 4,
  },
];

const DEMO_ARTISTS: Artist[] = [
  { id: 'art-1', name: 'Jerry Goldsmith', albumCount: 2 },
  { id: 'art-2', name: 'Jay Chattaway', albumCount: 1 },
  { id: 'art-3', name: 'William T. Riker Quartet', albumCount: 1 },
  { id: 'art-4', name: 'Data Chamber Ensemble', albumCount: 1 },
  { id: 'art-5', name: 'Stellar Cartography', albumCount: 1 },
];

const DEMO_GENRES: Genre[] = [
  { id: 'gen-1', name: 'Orchestral Score', albumCount: 3 },
  { id: 'gen-2', name: 'Jazz', albumCount: 1 },
  { id: 'gen-3', name: 'Chamber Noir', albumCount: 1 },
  { id: 'gen-4', name: 'Subspace Ambient', albumCount: 1 },
];

const DEMO_TRACKS: Track[] = [
  // Jerry Goldsmith — Star Trek: The Next Generation — Main Title Suite (24/192 FLAC)
  makeTrack({
    id: 'trk-101',
    title: 'Main Title (Enterprise-D Fanfare)',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'Star Trek: The Next Generation — Main Title Suite',
    albumId: 'alb-1',
    genre: 'Orchestral Score',
    year: 1987,
    trackNumber: 1,
    duration: 118,
    artworkUrl: COVERS.tngSuite,
    bitrate: '5210kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-102',
    title: 'Encounter at Farpoint — Overture',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'Star Trek: The Next Generation — Main Title Suite',
    albumId: 'alb-1',
    genre: 'Orchestral Score',
    year: 1987,
    trackNumber: 2,
    duration: 342,
    artworkUrl: COVERS.tngSuite,
    bitrate: '5040kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-103',
    title: 'Warp Factor Nine — Engagement Suite',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'Star Trek: The Next Generation — Main Title Suite',
    albumId: 'alb-1',
    genre: 'Orchestral Score',
    year: 1987,
    trackNumber: 3,
    duration: 294,
    artworkUrl: COVERS.tngSuite,
    bitrate: '5180kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-104',
    title: 'Starfleet Command — End Credits',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'Star Trek: The Next Generation — Main Title Suite',
    albumId: 'alb-1',
    genre: 'Orchestral Score',
    year: 1987,
    trackNumber: 4,
    duration: 265,
    artworkUrl: COVERS.tngSuite,
    bitrate: '4960kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),

  // Jay Chattaway — The Inner Light — Ressikan Flute Symphony (24/96 FLAC)
  makeTrack({
    id: 'trk-201',
    title: 'The Inner Light (Main Flute Theme)',
    artist: 'Jay Chattaway',
    artistId: 'art-2',
    album: 'The Inner Light — Ressikan Flute Symphony',
    albumId: 'alb-2',
    genre: 'Orchestral Score',
    year: 1992,
    trackNumber: 1,
    duration: 248,
    artworkUrl: COVERS.innerLight,
    bitrate: '3120kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-202',
    title: 'Kataan Sunset — Adagio for Strings',
    artist: 'Jay Chattaway',
    artistId: 'art-2',
    album: 'The Inner Light — Ressikan Flute Symphony',
    albumId: 'alb-2',
    genre: 'Orchestral Score',
    year: 1992,
    trackNumber: 2,
    duration: 364,
    artworkUrl: COVERS.innerLight,
    bitrate: '2980kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-203',
    title: "Batai's Song (Orchestral Suite)",
    artist: 'Jay Chattaway',
    artistId: 'art-2',
    album: 'The Inner Light — Ressikan Flute Symphony',
    albumId: 'alb-2',
    genre: 'Orchestral Score',
    year: 1992,
    trackNumber: 3,
    duration: 412,
    artworkUrl: COVERS.innerLight,
    bitrate: '3050kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-204',
    title: 'Memory Probe — Reprise in D Minor',
    artist: 'Jay Chattaway',
    artistId: 'art-2',
    album: 'The Inner Light — Ressikan Flute Symphony',
    albumId: 'alb-2',
    genre: 'Orchestral Score',
    year: 1992,
    trackNumber: 4,
    duration: 319,
    artworkUrl: COVERS.innerLight,
    bitrate: '2890kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),

  // William T. Riker Quartet — Ten Forward Late Night Jazz (24/96 FLAC)
  makeTrack({
    id: 'trk-301',
    title: 'Night Bird (Trombone Solo)',
    artist: 'William T. Riker Quartet',
    artistId: 'art-3',
    album: 'Ten Forward Late Night Jazz',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 2368,
    trackNumber: 1,
    duration: 386,
    artworkUrl: COVERS.tenForward,
    bitrate: '3090kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-302',
    title: 'Synthehol Blues at Deck Ten',
    artist: 'William T. Riker Quartet',
    artistId: 'art-3',
    album: 'Ten Forward Late Night Jazz',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 2368,
    trackNumber: 2,
    duration: 334,
    artworkUrl: COVERS.tenForward,
    bitrate: '2940kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-303',
    title: 'Moonlight Over Betazed',
    artist: 'William T. Riker Quartet',
    artistId: 'art-3',
    album: 'Ten Forward Late Night Jazz',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 2368,
    trackNumber: 3,
    duration: 421,
    artworkUrl: COVERS.tenForward,
    bitrate: '3010kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-304',
    title: "Guinan's Last Call",
    artist: 'William T. Riker Quartet',
    artistId: 'art-3',
    album: 'Ten Forward Late Night Jazz',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 2368,
    trackNumber: 4,
    duration: 358,
    artworkUrl: COVERS.tenForward,
    bitrate: '2870kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),

  // Data Chamber Ensemble — Holodeck Program 47: Dixon Hill Noir (24/88.2 FLAC)
  makeTrack({
    id: 'trk-401',
    title: 'San Francisco 1941 — Rain on Market Street',
    artist: 'Data Chamber Ensemble',
    artistId: 'art-4',
    album: 'Holodeck Program 47: Dixon Hill Noir',
    albumId: 'alb-4',
    genre: 'Chamber Noir',
    year: 2366,
    trackNumber: 1,
    duration: 312,
    artworkUrl: COVERS.holodeck47,
    bitrate: '2810kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-402',
    title: 'The Big Goodbye (Positronic Nocturne)',
    artist: 'Data Chamber Ensemble',
    artistId: 'art-4',
    album: 'Holodeck Program 47: Dixon Hill Noir',
    albumId: 'alb-4',
    genre: 'Chamber Noir',
    year: 2366,
    trackNumber: 2,
    duration: 405,
    artworkUrl: COVERS.holodeck47,
    bitrate: '2760kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-403',
    title: "Cyrus Redblock's Parlor",
    artist: 'Data Chamber Ensemble',
    artistId: 'art-4',
    album: 'Holodeck Program 47: Dixon Hill Noir',
    albumId: 'alb-4',
    genre: 'Chamber Noir',
    year: 2366,
    trackNumber: 3,
    duration: 288,
    artworkUrl: COVERS.holodeck47,
    bitrate: '2690kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-404',
    title: 'Arch Exit — Violin Concerto in G',
    artist: 'Data Chamber Ensemble',
    artistId: 'art-4',
    album: 'Holodeck Program 47: Dixon Hill Noir',
    albumId: 'alb-4',
    genre: 'Chamber Noir',
    year: 2366,
    trackNumber: 4,
    duration: 374,
    artworkUrl: COVERS.holodeck47,
    bitrate: '2840kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),

  // Jerry Goldsmith — First Contact — Orchestral Score (24/192 FLAC)
  makeTrack({
    id: 'trk-501',
    title: 'Main Title / Locutus',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'First Contact — Orchestral Score',
    albumId: 'alb-5',
    genre: 'Orchestral Score',
    year: 1996,
    trackNumber: 1,
    duration: 314,
    artworkUrl: COVERS.firstContact,
    bitrate: '5320kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-502',
    title: 'Red Alert — Battle of Sector 001',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'First Contact — Orchestral Score',
    albumId: 'alb-5',
    genre: 'Orchestral Score',
    year: 1996,
    trackNumber: 2,
    duration: 428,
    artworkUrl: COVERS.firstContact,
    bitrate: '5410kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-503',
    title: 'Flight of the Phoenix',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'First Contact — Orchestral Score',
    albumId: 'alb-5',
    genre: 'Orchestral Score',
    year: 1996,
    trackNumber: 3,
    duration: 379,
    artworkUrl: COVERS.firstContact,
    bitrate: '5150kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-504',
    title: 'First Contact — Sovereign Theme',
    artist: 'Jerry Goldsmith',
    artistId: 'art-1',
    album: 'First Contact — Orchestral Score',
    albumId: 'alb-5',
    genre: 'Orchestral Score',
    year: 1996,
    trackNumber: 4,
    duration: 356,
    artworkUrl: COVERS.firstContact,
    bitrate: '5260kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),

  // Stellar Cartography — Subspace Harmonics Vol. IV (24/96 FLAC)
  makeTrack({
    id: 'trk-601',
    title: 'Mutara Nebula — Ambient Drift',
    artist: 'Stellar Cartography',
    artistId: 'art-5',
    album: 'Subspace Harmonics Vol. IV',
    albumId: 'alb-6',
    genre: 'Subspace Ambient',
    year: 2370,
    trackNumber: 1,
    duration: 468,
    artworkUrl: COVERS.subspaceHarmonics,
    bitrate: '2920kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-602',
    title: 'Dilithium Chamber Resonance (47 Hz)',
    artist: 'Stellar Cartography',
    artistId: 'art-5',
    album: 'Subspace Harmonics Vol. IV',
    albumId: 'alb-6',
    genre: 'Subspace Ambient',
    year: 2370,
    trackNumber: 2,
    duration: 392,
    artworkUrl: COVERS.subspaceHarmonics,
    bitrate: '3040kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-603',
    title: 'Bajoran Wormhole — Quantum Array',
    artist: 'Stellar Cartography',
    artistId: 'art-5',
    album: 'Subspace Harmonics Vol. IV',
    albumId: 'alb-6',
    genre: 'Subspace Ambient',
    year: 2370,
    trackNumber: 3,
    duration: 514,
    artworkUrl: COVERS.subspaceHarmonics,
    bitrate: '2980kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-604',
    title: 'Deep Space Telemetry Sweep',
    artist: 'Stellar Cartography',
    artistId: 'art-5',
    album: 'Subspace Harmonics Vol. IV',
    albumId: 'alb-6',
    genre: 'Subspace Ambient',
    year: 2370,
    trackNumber: 4,
    duration: 435,
    artworkUrl: COVERS.subspaceHarmonics,
    bitrate: '2860kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
];

interface DemoPlaylistRecord {
  id: string;
  name: string;
  trackIds: string[];
}

interface DemoPlayerState {
  player: Player;
  queue: Track[];
  curIndex: number;
  time: number;
  shuffle: ShuffleMode;
  repeat: RepeatMode;
  sleepUntilMs: number | null;
  updatedAt: number;
  audioPrefs: PlayerAudioPrefs;
}

function reindexTracks(tracks: Track[]): Track[] {
  return tracks.map((t, idx) => ({ ...t, playlistIndex: idx }));
}

function normId(id: string): string {
  return id.trim().toLowerCase();
}

const DEFAULT_DEMO_PLAYER_COUNT = 4;
const MAX_DEMO_PLAYER_COUNT = 14;

function getDemoPlayerCountOverride(search?: string): number {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!query) return DEFAULT_DEMO_PLAYER_COUNT;
  try {
    const params = new URLSearchParams(query);
    const raw = params.get('demoPlayers')?.trim();
    if (!raw) return DEFAULT_DEMO_PLAYER_COUNT;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_DEMO_PLAYER_COUNT;
    return Math.min(MAX_DEMO_PLAYER_COUNT, Math.max(1, parsed));
  } catch {
    return DEFAULT_DEMO_PLAYER_COUNT;
  }
}

interface ExtraDemoDeckSpec {
  id: string;
  name: string;
  model: string;
  modelName: string;
  ip: string;
  power: boolean;
  mode: 'play' | 'pause' | 'stop';
  volume: number;
  firmware: string;
  trackIds: string[];
}

const EXTRA_DEMO_DECKS: readonly ExtraDemoDeckSpec[] = [
  {
    id: '02:17:01:0d:00:05',
    name: 'Sickbay // Deck 12',
    model: 'squeezelite',
    modelName: 'Squeezelite-JR',
    ip: '10.17.1.12',
    power: true,
    mode: 'pause',
    volume: 42,
    firmware: '2.0.0-JR',
    trackIds: ['trk-201', 'trk-202', 'trk-601'],
  },
  {
    id: '02:17:01:0d:00:06',
    name: 'Astrometrics Lab // Deck 08',
    model: 'squeezelite',
    modelName: 'piCorePlayer',
    ip: '10.17.1.18',
    power: true,
    mode: 'play',
    volume: 58,
    firmware: '9.0.0-pCP',
    trackIds: ['trk-601', 'trk-602', 'trk-603', 'trk-604'],
  },
  {
    id: '02:17:01:0d:00:07',
    name: 'Holodeck 3 // Deck 11',
    model: 'squeezelite',
    modelName: 'WiiM Pro',
    ip: '10.17.1.24',
    power: true,
    mode: 'stop',
    volume: 66,
    firmware: '4.8.631',
    trackIds: ['trk-401', 'trk-402', 'trk-403', 'trk-404'],
  },
  {
    id: '02:17:01:0d:00:08',
    name: 'Shuttlebay 2 // Deck 04',
    model: 'squeezelite',
    modelName: 'Squeezelite-JR',
    ip: '10.17.1.28',
    power: true,
    mode: 'play',
    volume: 54,
    firmware: '2.0.0-JR',
    trackIds: ['trk-501', 'trk-502', 'trk-503', 'trk-504'],
  },
  {
    id: '02:17:01:0d:00:09',
    name: 'Observation Lounge // Deck 01',
    model: 'boom',
    modelName: 'Squeezebox Boom',
    ip: '10.17.1.30',
    power: true,
    mode: 'pause',
    volume: 40,
    firmware: '7.8.0-r16754',
    trackIds: ['trk-301', 'trk-302', 'trk-303', 'trk-304'],
  },
  {
    id: '02:17:01:0d:00:0a',
    name: 'Battle Bridge // Deck 08',
    model: 'squeezelite',
    modelName: 'Squeezelite-JR',
    ip: '10.17.1.32',
    power: true,
    mode: 'stop',
    volume: 72,
    firmware: '2.0.0-JR',
    trackIds: ['trk-502', 'trk-103', 'trk-504'],
  },
  {
    id: '02:17:01:0d:00:0b',
    name: 'Torpedo Bay // Deck 38',
    model: 'squeezelite',
    modelName: 'piCorePlayer',
    ip: '10.17.1.38',
    power: true,
    mode: 'stop',
    volume: 60,
    firmware: '9.0.0-pCP',
    trackIds: ['trk-501', 'trk-502', 'trk-101'],
  },
  {
    id: '02:17:01:0d:00:0c',
    name: 'Warp Core 2 // Deck 36',
    model: 'squeezelite',
    modelName: 'WiiM Mini',
    ip: '10.17.1.40',
    power: true,
    mode: 'play',
    volume: 46,
    firmware: '4.6.520',
    trackIds: ['trk-602', 'trk-603', 'trk-604'],
  },
  {
    id: '02:17:01:0d:00:0d',
    name: 'Stellar Cartography // Deck 11',
    model: 'squeezelite',
    modelName: 'Squeezelite-JR',
    ip: '10.17.1.42',
    power: true,
    mode: 'pause',
    volume: 38,
    firmware: '2.0.0-JR',
    trackIds: ['trk-601', 'trk-203', 'trk-204'],
  },
  {
    id: '02:17:01:0d:00:0e',
    name: 'Transporter Room 3 // Deck 06',
    model: 'baby',
    modelName: 'Squeezebox Radio',
    ip: '10.17.1.44',
    power: false,
    mode: 'stop',
    volume: 44,
    firmware: '7.8.0-r16754',
    trackIds: ['trk-104', 'trk-304', 'trk-404'],
  },
];

/**
 * Fully interactive offline USS Enterprise NCC-1701-D Simulation Core implementing `LmsApi`.
 * Activated ONLY when explicitly requested via `?demo=1` or user toggle; live same-origin
 * `/jsonrpc.js` is ALWAYS the default.
 */
export class DemoLmsApi implements LmsApi {
  private readonly states = new Map<string, DemoPlayerState>();
  private rootFavorites: Favorite[] = [
    {
      id: 'fav-folder-1',
      name: 'Subspace Lossless Relays',
      type: 'link',
      image: COVERS.subspaceCyan,
      hasItems: true,
      isAudio: false,
    },
    {
      id: 'fav-2',
      name: 'Star Trek: TNG Main Title Suite (24/192) — Jerry Goldsmith',
      type: 'playlist',
      image: COVERS.tngSuite,
      hasItems: false,
      isAudio: true,
      url: 'file:///lcars/archive/alb-1/trk-101.flc',
    },
    {
      id: 'fav-3',
      name: 'The Inner Light (Main Flute Theme) — Jay Chattaway',
      type: 'audio',
      image: COVERS.innerLight,
      hasItems: false,
      isAudio: true,
      url: 'file:///lcars/archive/alb-2/trk-201.flc',
    },
  ];
  private folder1Favorites: Favorite[] = [
    {
      id: 'fav-1.1',
      name: 'Radio Paradise — Main Mix (FLAC)',
      type: 'audio',
      image: COVERS.subspaceGold,
      hasItems: false,
      isAudio: true,
      url: 'https://stream.radioparadise.com/flac',
    },
    {
      id: 'fav-1.2',
      name: 'Radio Paradise — Mellow Mix (FLAC)',
      type: 'audio',
      image: COVERS.subspaceGold,
      hasItems: false,
      isAudio: true,
      url: 'https://stream.radioparadise.com/mellow-flac',
    },
    {
      id: 'fav-1.3',
      name: 'Starfleet Subspace Beacon 47 (Jazz Relay)',
      type: 'audio',
      image: COVERS.subspaceCyan,
      hasItems: false,
      isAudio: true,
      url: 'https://subspace.starfleet.example/relay47',
    },
  ];
  private playlists: DemoPlaylistRecord[] = [
    {
      id: 'pl-1',
      name: 'Bridge Command Suite',
      trackIds: ['trk-101', 'trk-102', 'trk-501', 'trk-503', 'trk-201'],
    },
    {
      id: 'pl-2',
      name: 'Ten Forward After Hours',
      trackIds: ['trk-301', 'trk-302', 'trk-303', 'trk-401', 'trk-402'],
    },
    {
      id: 'pl-3',
      name: 'Deep Space Telemetry & Flute',
      trackIds: ['trk-201', 'trk-202', 'trk-601', 'trk-602', 'trk-603'],
    },
  ];
  private rescanStartedAt: number | null = null;
  private rescanDurationMs = 9000;

  constructor(options?: { playerCount?: number }) {
    const requestedCount =
      options?.playerCount !== undefined
        ? Math.min(MAX_DEMO_PLAYER_COUNT, Math.max(1, Math.floor(options.playerCount)))
        : getDemoPlayerCountOverride();
    const now = Date.now();
    const bridgeId = DEMO_INITIAL_PLAYER_ID;
    const tenForwardId = '02:17:01:0d:00:02';
    const readyRoomId = '02:17:01:0d:00:03';
    const engineeringId = '02:17:01:0d:00:04';

    const bridgeQueue = reindexTracks(
      ['trk-101', 'trk-102', 'trk-103', 'trk-201', 'trk-501', 'trk-301'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );
    const readyRoomQueue = reindexTracks(
      ['trk-201', 'trk-202', 'trk-203', 'trk-404'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );
    const engineeringQueue = reindexTracks(
      ['trk-601', 'trk-602', 'trk-603', 'trk-502'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );

    const defaultPrefs: PlayerAudioPrefs = {
      transitionType: 0,
      transitionDuration: 5,
      replayGainMode: 2,
      syncVolume: false,
      digitalVolumeControl: true,
    };

    const baseStates: Array<[string, DemoPlayerState]> = [
      [
        bridgeId,
        {
          player: {
            id: bridgeId,
            name: 'Bridge Deck 01 // Main Viewer',
            model: 'squeezelite',
            modelName: 'Squeezelite-JR',
            ip: '10.17.1.10',
            connected: true,
            power: true,
            isPlaying: true,
            mode: 'play',
            volume: 64,
            muted: false,
            syncMaster: null,
            syncSlaves: requestedCount >= 2 ? [tenForwardId] : [],
            canPowerOff: true,
            firmware: '2.0.0-JR',
          },
          queue: bridgeQueue,
          curIndex: 0,
          time: 42,
          shuffle: 0,
          repeat: 2,
          sleepUntilMs: null,
          updatedAt: now,
          audioPrefs: { ...defaultPrefs },
        },
      ],
      [
        tenForwardId,
        {
          player: {
            id: tenForwardId,
            name: 'Ten Forward Lounge // Deck 10',
            model: 'squeezelite',
            modelName: 'WiiM Pro',
            ip: '10.17.1.14',
            connected: true,
            power: true,
            isPlaying: true,
            mode: 'play',
            volume: 48,
            muted: false,
            syncMaster: bridgeId,
            syncSlaves: [],
            canPowerOff: true,
            firmware: '4.8.631',
          },
          queue: bridgeQueue.map((t) => ({ ...t })),
          curIndex: 0,
          time: 42,
          shuffle: 0,
          repeat: 2,
          sleepUntilMs: null,
          updatedAt: now,
          audioPrefs: { ...defaultPrefs },
        },
      ],
      [
        readyRoomId,
        {
          player: {
            id: readyRoomId,
            name: 'Ready Room // Deck 01',
            model: 'squeezelite',
            modelName: 'piCorePlayer',
            ip: '10.17.1.21',
            connected: true,
            power: true,
            isPlaying: false,
            mode: 'pause',
            volume: 36,
            muted: false,
            syncMaster: null,
            syncSlaves: [],
            canPowerOff: true,
            firmware: '9.0.0-pCP',
          },
          queue: readyRoomQueue,
          curIndex: 0,
          time: 84,
          shuffle: 0,
          repeat: 0,
          sleepUntilMs: null,
          updatedAt: now,
          audioPrefs: { ...defaultPrefs },
        },
      ],
      [
        engineeringId,
        {
          player: {
            id: engineeringId,
            name: 'Main Engineering // Deck 36',
            model: 'fab4',
            modelName: 'Squeezebox Touch',
            ip: '10.17.1.36',
            connected: true,
            power: false,
            isPlaying: false,
            mode: 'stop',
            volume: 52,
            muted: false,
            syncMaster: null,
            syncSlaves: [],
            canPowerOff: true,
            firmware: '7.8.0-r16754',
          },
          queue: engineeringQueue,
          curIndex: 1,
          time: 0,
          shuffle: 1,
          repeat: 0,
          sleepUntilMs: null,
          updatedAt: now,
          audioPrefs: { ...defaultPrefs },
        },
      ],
    ];

    for (const [id, st] of baseStates.slice(0, requestedCount)) {
      this.states.set(id, st);
    }

    if (requestedCount > baseStates.length) {
      const extraNeeded = requestedCount - baseStates.length;
      for (const spec of EXTRA_DEMO_DECKS.slice(0, extraNeeded)) {
        const extraQueue = reindexTracks(
          spec.trackIds
            .map((tid) => DEMO_TRACKS.find((t) => t.id === tid))
            .filter((t): t is Track => Boolean(t)),
        );
        this.states.set(spec.id, {
          player: {
            id: spec.id,
            name: spec.name,
            model: spec.model,
            modelName: spec.modelName,
            ip: spec.ip,
            connected: true,
            power: spec.power,
            isPlaying: spec.mode === 'play',
            mode: spec.mode,
            volume: spec.volume,
            muted: false,
            syncMaster: null,
            syncSlaves: [],
            canPowerOff: true,
            firmware: spec.firmware,
          },
          queue: extraQueue,
          curIndex: 0,
          time: spec.mode === 'stop' ? 0 : 28,
          shuffle: 0,
          repeat: 0,
          sleepUntilMs: null,
          updatedAt: now,
          audioPrefs: { ...defaultPrefs },
        });
      }
    }
  }

  private getState(playerId: string): DemoPlayerState {
    const direct = this.states.get(playerId);
    if (direct) return direct;
    const match = Array.from(this.states.values()).find(
      (s) => normId(s.player.id) === normId(playerId),
    );
    if (match) return match;
    const first = Array.from(this.states.values())[0];
    if (!first) {
      throw new Error(`Demo player not found: ${playerId}`);
    }
    return first;
  }

  private getGroupPeers(state: DemoPlayerState): DemoPlayerState[] {
    const masterId = state.player.syncMaster ?? state.player.id;
    const master = this.getState(masterId);
    const peers = [master];
    for (const slaveId of master.player.syncSlaves) {
      const slave = this.states.get(slaveId);
      if (slave && slave.player.id !== master.player.id) {
        peers.push(slave);
      }
    }
    return peers;
  }

  private advanceSimulation(now = Date.now()): void {
    for (const state of this.states.values()) {
      if (state.sleepUntilMs !== null && now >= state.sleepUntilMs) {
        state.sleepUntilMs = null;
        state.player.mode = 'stop';
        state.player.isPlaying = false;
        state.player.power = false;
        state.time = 0;
        state.updatedAt = now;
        continue;
      }

      if (state.player.mode !== 'play') {
        state.updatedAt = now;
        continue;
      }

      const elapsed = Math.max(0, (now - state.updatedAt) / 1000);
      state.updatedAt = now;
      if (elapsed <= 0) continue;

      const curTrack = state.queue[state.curIndex];
      if (!curTrack) {
        state.player.mode = 'stop';
        state.player.isPlaying = false;
        state.time = 0;
        continue;
      }

      if (curTrack.duration <= 0) {
        state.time += elapsed;
        continue;
      }

      state.time += elapsed;
      while (state.time >= curTrack.duration) {
        if (state.repeat === 1) {
          state.time -= curTrack.duration;
          break;
        }
        if (state.curIndex + 1 < state.queue.length) {
          state.time -= curTrack.duration;
          state.curIndex += 1;
          const nextTrack = state.queue[state.curIndex];
          if (!nextTrack || nextTrack.duration <= 0) break;
        } else if (state.repeat === 2 && state.queue.length > 0) {
          state.time = 0;
          state.curIndex = 0;
          break;
        } else {
          state.time = 0;
          state.player.mode = 'stop';
          state.player.isPlaying = false;
          break;
        }
      }
    }
  }

  private applyToSyncGroup(
    playerId: string,
    mutator: (member: DemoPlayerState, now: number) => void,
  ): void {
    const now = Date.now();
    this.advanceSimulation(now);
    const target = this.getState(playerId);
    const peers = this.getGroupPeers(target);
    for (const peer of peers) {
      mutator(peer, now);
      peer.updatedAt = now;
    }
  }

  private computeRescanProgress(now = Date.now()): RescanProgress {
    if (this.rescanStartedAt === null) {
      return { rescanning: false, steps: [] };
    }
    const elapsed = now - this.rescanStartedAt;
    if (elapsed >= this.rescanDurationMs) {
      this.rescanStartedAt = null;
      return { rescanning: false, totalTime: '00:00:09', steps: [] };
    }
    const pct = Math.min(99, Math.floor((elapsed / this.rescanDurationMs) * 100));
    const step1 = Math.min(100, pct * 3);
    const step2 = pct < 33 ? 0 : Math.min(100, (pct - 33) * 3);
    const step3 = pct < 66 ? 0 : Math.min(100, (pct - 66) * 3);
    const activeStep =
      step1 < 100 ? 'discovering_files' : step2 < 100 ? 'directory' : 'artwork';
    return {
      rescanning: true,
      totalTime: `00:00:${String(Math.floor(elapsed / 1000)).padStart(2, '0')}`,
      activeStep,
      percent: pct,
      steps: [
        { name: 'discovering_files', progress: step1 },
        { name: 'directory', progress: step2 },
        { name: 'artwork', progress: step3 },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // Server & Players
  // --------------------------------------------------------------------------

  async getServerStatus(): Promise<ServerStatus> {
    const now = Date.now();
    this.advanceSimulation(now);
    const rescan = this.computeRescanProgress(now);
    const totalDuration = DEMO_TRACKS.reduce((sum, t) => sum + t.duration, 0);

    return {
      serverName: 'USS ENTERPRISE NCC-1701-D // LCARS 47',
      serverVersion: '9.0.2-LCARS-SIM',
      serverUuid: 'ncc-1701-d-lcars-47-sim',
      ip: '10.17.1.1',
      httpPort: 9000,
      libraryStats: {
        totalTracks: DEMO_TRACKS.length,
        totalAlbums: DEMO_ALBUMS.length,
        totalArtists: DEMO_ARTISTS.length,
        totalGenres: DEMO_GENRES.length,
        totalDuration,
        scanning: rescan.rescanning,
        ...(rescan.rescanning && rescan.activeStep
          ? { scanProgress: `${rescan.activeStep} (${rescan.percent ?? 0}%)` }
          : {}),
      },
      players: Array.from(this.states.values()).map((s) => ({
        ...s.player,
        syncSlaves: [...s.player.syncSlaves],
      })),
      ...(rescan.rescanning ? { rescanProgress: rescan } : {}),
      updatedAt: now,
    };
  }

  async getPlayers(): Promise<Player[]> {
    const s = await this.getServerStatus();
    return s.players;
  }

  async getPlayerStatus(playerId: string, queueLimit = 100): Promise<PlaybackStatus> {
    const now = Date.now();
    this.advanceSimulation(now);
    const st = this.getState(playerId);
    const currentTrack = st.queue[st.curIndex] ?? null;
    const syncedWith = this.getGroupPeers(st)
      .map((p) => p.player.id)
      .filter((id) => id !== st.player.id);
    const sleepRemainingSec =
      st.sleepUntilMs !== null ? Math.max(0, Math.round((st.sleepUntilMs - now) / 1000)) : 0;

    const windowStart = computeQueueWindowStart(st.curIndex, st.queue.length, queueLimit);
    const queueWindow = st.queue
      .slice(windowStart, windowStart + queueLimit)
      .map((t) => ({ ...t }));

    return {
      playerId: st.player.id,
      playerName: st.player.name,
      power: st.player.power,
      mode: st.player.mode,
      time: st.time,
      duration: currentTrack?.duration ?? 0,
      volume: st.player.volume,
      muted: st.player.muted,
      shuffle: st.shuffle,
      repeat: st.repeat,
      playlistTracks: st.queue.length,
      playlistCurIndex: currentTrack ? st.curIndex : -1,
      queueWindowStart: windowStart,
      currentTrack: currentTrack ? { ...currentTrack } : null,
      queue: queueWindow,
      syncedWith,
      syncMaster: st.player.syncMaster,
      syncSlaves: [...st.player.syncSlaves],
      rate: st.player.mode === 'play' ? 1 : 0,
      isRemote: Boolean(currentTrack?.remote),
      currentTitle: currentTrack?.remote ? currentTrack.title : undefined,
      sleepRemainingSec,
      updatedAt: now,
    };
  }

  async getQueueSlice(playerId: string, start: number, limit = 100): Promise<Track[]> {
    const st = this.getState(playerId);
    const safeStart = Math.max(0, Math.floor(start));
    const safeLimit = Math.max(1, Math.floor(limit));
    return st.queue.slice(safeStart, safeStart + safeLimit).map((t) => ({ ...t }));
  }

  async getRescanProgress(): Promise<RescanProgress> {
    return this.computeRescanProgress(Date.now());
  }

  async triggerRescan(_mode: 'rescan' | 'wipecache' = 'rescan'): Promise<void> {
    this.rescanStartedAt = Date.now();
  }

  async abortRescan(): Promise<void> {
    this.rescanStartedAt = null;
  }

  // --------------------------------------------------------------------------
  // Transport & Player Controls
  // --------------------------------------------------------------------------

  async playbackControl(playerId: string, action: PlaybackAction): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (action === 'play') {
        st.player.power = true;
        st.player.mode = st.queue.length > 0 ? 'play' : 'stop';
        st.player.isPlaying = st.player.mode === 'play';
      } else if (action === 'pause') {
        st.player.mode = 'pause';
        st.player.isPlaying = false;
      } else if (action === 'toggle') {
        if (st.player.mode === 'play') {
          st.player.mode = 'pause';
          st.player.isPlaying = false;
        } else if (st.queue.length > 0) {
          st.player.power = true;
          st.player.mode = 'play';
          st.player.isPlaying = true;
        }
      } else if (action === 'stop') {
        st.player.mode = 'stop';
        st.player.isPlaying = false;
        st.time = 0;
      } else if (action === 'next' && st.queue.length > 0) {
        if (st.curIndex + 1 < st.queue.length) {
          st.curIndex += 1;
        } else if (st.repeat === 2) {
          st.curIndex = 0;
        }
        st.time = 0;
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      } else if (action === 'prev' && st.queue.length > 0) {
        if (st.time > 4) {
          st.time = 0;
        } else if (st.curIndex > 0) {
          st.curIndex -= 1;
          st.time = 0;
        } else if (st.repeat === 2) {
          st.curIndex = st.queue.length - 1;
          st.time = 0;
        } else {
          st.time = 0;
        }
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      }
    });
  }

  async seek(playerId: string, seconds: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      const dur = st.queue[st.curIndex]?.duration ?? 0;
      const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
      st.time = dur > 0 ? Math.min(dur, target) : target;
    });
  }

  async setVolume(playerId: string, volume: number): Promise<void> {
    const st = this.getState(playerId);
    const clamped = Math.min(100, Math.max(0, Math.round(volume)));
    st.player.volume = clamped;
    if (clamped > 0 && st.player.muted) {
      st.player.muted = false;
    }
  }

  async adjustVolume(playerId: string, delta: number): Promise<void> {
    const st = this.getState(playerId);
    await this.setVolume(playerId, st.player.volume + Math.round(delta));
  }

  async setMute(playerId: string, muted: boolean | 'toggle'): Promise<void> {
    const st = this.getState(playerId);
    st.player.muted = muted === 'toggle' ? !st.player.muted : muted;
  }

  async setPower(playerId: string, power: boolean): Promise<void> {
    const st = this.getState(playerId);
    st.player.power = power;
    if (!power) {
      st.player.mode = 'stop';
      st.player.isPlaying = false;
    }
  }

  async setShuffle(playerId: string, mode: ShuffleMode): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.shuffle = mode;
    });
  }

  async setRepeat(playerId: string, mode: RepeatMode): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.repeat = mode;
    });
  }

  async setSleepTimer(playerId: string, seconds: number): Promise<void> {
    const clamped = Math.max(0, Math.floor(seconds));
    const st = this.getState(playerId);
    st.sleepUntilMs = clamped > 0 ? Date.now() + clamped * 1000 : null;
  }

  async renamePlayer(playerId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    const st = this.getState(playerId);
    st.player.name = trimmed;
  }

  async getPlayerAudioPrefs(playerId: string): Promise<PlayerAudioPrefs> {
    return { ...this.getState(playerId).audioPrefs };
  }

  async setPlayerAudioPrefs(
    playerId: string,
    patch: Partial<PlayerAudioPrefs>,
  ): Promise<PlayerAudioPrefs> {
    const st = this.getState(playerId);
    st.audioPrefs = { ...st.audioPrefs, ...patch };
    return { ...st.audioPrefs };
  }

  // --------------------------------------------------------------------------
  // Multi-Deck Sync
  // --------------------------------------------------------------------------

  async syncPlayers(leaderPlayerId: string, joiningPlayerId: string): Promise<void> {
    const now = Date.now();
    this.advanceSimulation(now);
    const leader = this.getState(leaderPlayerId);
    const joining = this.getState(joiningPlayerId);
    if (leader.player.id === joining.player.id) return;

    await this.unsyncPlayer(joining.player.id);

    const rootMaster = leader.player.syncMaster
      ? this.getState(leader.player.syncMaster)
      : leader;

    if (!rootMaster.player.syncSlaves.includes(joining.player.id)) {
      rootMaster.player.syncSlaves.push(joining.player.id);
    }
    joining.player.syncMaster = rootMaster.player.id;
    joining.player.syncSlaves = [];

    // Mirror leader's queue and playback state onto joining ship deck
    joining.queue = rootMaster.queue.map((t) => ({ ...t }));
    joining.curIndex = rootMaster.curIndex;
    joining.time = rootMaster.time;
    joining.shuffle = rootMaster.shuffle;
    joining.repeat = rootMaster.repeat;
    joining.player.power = rootMaster.player.power || rootMaster.player.isPlaying;
    joining.player.mode = rootMaster.player.mode;
    joining.player.isPlaying = rootMaster.player.isPlaying;
    joining.updatedAt = now;
  }

  async unsyncPlayer(playerId: string): Promise<void> {
    const target = this.getState(playerId);

    if (target.player.syncMaster) {
      const master = this.getState(target.player.syncMaster);
      master.player.syncSlaves = master.player.syncSlaves.filter(
        (id) => normId(id) !== normId(target.player.id),
      );
      target.player.syncMaster = null;
    }

    if (target.player.syncSlaves.length > 0) {
      const remaining = target.player.syncSlaves
        .map((id) => this.states.get(id))
        .filter((s): s is DemoPlayerState => Boolean(s));
      target.player.syncSlaves = [];
      if (remaining.length > 0) {
        const newMaster = remaining[0];
        newMaster.player.syncMaster = null;
        newMaster.player.syncSlaves = remaining.slice(1).map((r) => r.player.id);
        for (const r of remaining.slice(1)) {
          r.player.syncMaster = newMaster.player.id;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Library / Starfleet Archive Queries
  // --------------------------------------------------------------------------

  async getAlbums(options?: AlbumQueryOptions): Promise<PagedResult<Album>> {
    let list = [...DEMO_ALBUMS];
    if (options?.artistId) {
      list = list.filter((a) => a.artistId === options.artistId);
    }
    if (options?.genreId) {
      const genre = DEMO_GENRES.find((g) => g.id === options.genreId);
      if (genre) {
        const albumIds = new Set(
          DEMO_TRACKS.filter((t) => t.genre === genre.name).map((t) => t.albumId),
        );
        list = list.filter((a) => albumIds.has(a.id));
      }
    }
    if (options?.year) {
      const targetYear = Number(options.year);
      if (Number.isFinite(targetYear)) {
        list = list.filter((a) => a.year === targetYear);
      }
    }
    if (options?.search?.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q),
      );
    }
    if (options?.sort === 'yearalbum' || options?.sort === 'new') {
      list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    } else if (options?.sort === 'artflow') {
      list.sort((a, b) => a.artist.localeCompare(b.artist));
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    const start = Math.max(0, Math.floor(options?.start ?? 0));
    const limit = Math.max(1, Math.floor(options?.limit ?? 60));
    return { items: list.slice(start, start + limit), total: list.length };
  }

  async getAlbumTracks(albumId: string): Promise<Track[]> {
    return DEMO_TRACKS.filter((t) => t.albumId === albumId)
      .sort((a, b) => (a.trackNumber ?? 0) - (b.trackNumber ?? 0))
      .map((t, idx) => ({ ...t, playlistIndex: idx }));
  }

  async getArtists(start = 0, limit = 100, search?: string): Promise<PagedResult<Artist>> {
    let list = [...DEMO_ARTISTS];
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((a) => a.name.toLowerCase().includes(q));
    }
    return { items: list.slice(start, start + limit), total: list.length };
  }

  async getGenres(start = 0, limit = 100): Promise<PagedResult<Genre>> {
    return { items: DEMO_GENRES.slice(start, start + limit), total: DEMO_GENRES.length };
  }

  async getPlaylists(start = 0, limit = 100): Promise<PagedResult<Playlist>> {
    const mapped: Playlist[] = this.playlists.map((p) => ({
      id: p.id,
      name: p.name,
      trackCount: p.trackIds.length,
    }));
    return { items: mapped.slice(start, start + limit), total: mapped.length };
  }

  async getPlaylistTracks(playlistId: string): Promise<Track[]> {
    const pl = this.playlists.find((p) => p.id === playlistId);
    if (!pl) return [];
    return pl.trackIds
      .map((id) => DEMO_TRACKS.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t))
      .map((t, idx) => ({ ...t, playlistIndex: idx }));
  }

  async getFavorites(itemId?: string): Promise<Favorite[]> {
    if (itemId === 'fav-folder-1') {
      return this.folder1Favorites.map((f) => ({ ...f }));
    }
    return this.rootFavorites.map((f) => ({ ...f }));
  }

  async addFavorite(
    url: string,
    title: string,
    options?: { type?: string; icon?: string },
  ): Promise<void> {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    const exists = [...this.rootFavorites, ...this.folder1Favorites].some(
      (f) => f.url?.toLowerCase() === cleanUrl.toLowerCase(),
    );
    if (exists) return;
    this.rootFavorites.push({
      id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: title.trim() || cleanUrl,
      type: options?.type ?? 'audio',
      image: options?.icon ?? COVERS.subspaceGold,
      hasItems: false,
      isAudio: true,
      url: cleanUrl,
    });
  }

  async deleteFavorite(itemId: string): Promise<void> {
    this.rootFavorites = this.rootFavorites.filter((f) => f.id !== itemId);
    this.folder1Favorites = this.folder1Favorites.filter((f) => f.id !== itemId);
  }

  async getMusicFolder(folderId?: string): Promise<MusicFolderItem[]> {
    if (!folderId) {
      return [
        { id: 'dir-orchestral', name: 'Starfleet Orchestral Masters (24-bit / 192kHz)', type: 'folder' },
        { id: 'dir-lounge', name: 'Ten Forward & Holodeck Archives (24-bit / 96 & 88.2kHz)', type: 'folder' },
        { id: 'dir-telemetry', name: 'Stellar Cartography Harmonics (24-bit / 96kHz)', type: 'folder' },
      ];
    }
    const filterMap: Record<string, string[]> = {
      'dir-orchestral': ['alb-1', 'alb-5'],
      'dir-lounge': ['alb-2', 'alb-3', 'alb-4'],
      'dir-telemetry': ['alb-6'],
    };
    const allowed = new Set(filterMap[folderId] ?? []);
    return DEMO_TRACKS.filter((t) => allowed.has(t.albumId ?? '')).map((t) => ({
      id: t.id,
      name: `${String(t.trackNumber ?? 1).padStart(2, '0')} - ${t.artist} - ${t.title}.flac`,
      type: 'track',
      url: t.url,
    }));
  }

  async search(term: string, limit = 25): Promise<SearchResults> {
    const q = term.trim().toLowerCase();
    if (!q) return { albums: [], artists: [], tracks: [], playlists: [] };

    return {
      albums: DEMO_ALBUMS.filter(
        (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q),
      ).slice(0, limit),
      artists: DEMO_ARTISTS.filter((a) => a.name.toLowerCase().includes(q)).slice(0, limit),
      tracks: DEMO_TRACKS.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q),
      ).slice(0, limit),
      playlists: this.playlists
        .filter((p) => p.name.toLowerCase().includes(q))
        .map((p) => ({ id: p.id, name: p.name, trackCount: p.trackIds.length }))
        .slice(0, limit),
    };
  }

  // --------------------------------------------------------------------------
  // Queue & Playback Mutations
  // --------------------------------------------------------------------------

  private applyQueueTracks(
    playerId: string,
    tracks: Track[],
    cmd: QueueCommand = 'load',
    startIndex = 0,
  ): void {
    if (tracks.length === 0) return;
    this.applyToSyncGroup(playerId, (st) => {
      if (cmd === 'load' || st.queue.length === 0) {
        st.queue = reindexTracks(tracks);
        st.curIndex = Math.max(0, Math.min(tracks.length - 1, startIndex));
        st.time = 0;
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      } else if (cmd === 'insert') {
        const insertAt = Math.min(st.queue.length, Math.max(0, st.curIndex + 1));
        st.queue = reindexTracks([
          ...st.queue.slice(0, insertAt),
          ...tracks,
          ...st.queue.slice(insertAt),
        ]);
      } else {
        st.queue = reindexTracks([...st.queue, ...tracks]);
      }
    });
  }

  async queueAlbum(playerId: string, albumId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const tracks = await this.getAlbumTracks(albumId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async playAlbumFromTrack(
    playerId: string,
    albumId: string,
    trackIndex: number,
  ): Promise<void> {
    const tracks = await this.getAlbumTracks(albumId);
    this.applyQueueTracks(playerId, tracks, 'load', trackIndex);
  }

  async queueArtist(playerId: string, artistId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const tracks = DEMO_TRACKS.filter((t) => t.artistId === artistId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async queueGenre(playerId: string, genreId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const genre = DEMO_GENRES.find((g) => g.id === genreId);
    if (!genre) return;
    const tracks = DEMO_TRACKS.filter((t) => t.genre === genre.name);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async queueTrack(playerId: string, trackId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const track = DEMO_TRACKS.find((t) => t.id === trackId);
    if (!track) return;
    this.applyQueueTracks(playerId, [track], cmd, 0);
  }

  async queuePlaylist(
    playerId: string,
    playlistId: string,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    const tracks = await this.getPlaylistTracks(playlistId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async playPlaylistFromTrack(
    playerId: string,
    playlistId: string,
    trackIndex: number,
  ): Promise<void> {
    const tracks = await this.getPlaylistTracks(playlistId);
    this.applyQueueTracks(playerId, tracks, 'load', trackIndex);
  }

  async playFavorite(
    playerId: string,
    favoriteId: string,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    if (favoriteId === 'fav-2') {
      await this.queueAlbum(playerId, 'alb-1', cmd);
      return;
    }
    if (favoriteId === 'fav-3') {
      await this.queueTrack(playerId, 'trk-201', cmd);
      return;
    }

    const isSubspaceBeacon = favoriteId === 'fav-1.3';
    const isMellow = favoriteId === 'fav-1.2';
    const streamTrack = makeTrack({
      id: `stream-${favoriteId}`,
      title: isSubspaceBeacon
        ? 'Starfleet Subspace Beacon 47 (Jazz Relay)'
        : isMellow
          ? 'Radio Paradise — Mellow Mix (FLAC)'
          : 'Radio Paradise — Main Mix (FLAC)',
      artist: isSubspaceBeacon ? 'Starfleet Communications' : 'Radio Paradise',
      artistId: isSubspaceBeacon ? 'stream-sf47' : 'stream-rp',
      album: isSubspaceBeacon ? 'SUBSPACE COMMS ARRAY' : 'LOSSLESS FLAC RELAY',
      albumId: 'stream-live',
      genre: isSubspaceBeacon ? 'Jazz' : 'Eclectic',
      year: 2370,
      trackNumber: 1,
      duration: 0,
      artworkUrl: isSubspaceBeacon ? COVERS.subspaceCyan : COVERS.subspaceGold,
      type: isSubspaceBeacon ? 'mp3' : 'flc',
      bitrate: isSubspaceBeacon ? '256kbps' : '980kbps',
      sampleRate: 44100,
      sampleSize: 16,
      remote: true,
    });
    this.applyQueueTracks(playerId, [streamTrack], cmd, 0);
  }

  async playFolderItem(
    playerId: string,
    item: MusicFolderItem,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    if (item.type === 'track') {
      await this.queueTrack(playerId, item.id, cmd);
      return;
    }
    const children = await this.getMusicFolder(item.id);
    const tracks = children
      .map((c) => DEMO_TRACKS.find((t) => t.id === c.id))
      .filter((t): t is Track => Boolean(t));
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async jumpToQueueIndex(playerId: string, index: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (index < 0 || index >= st.queue.length) return;
      st.curIndex = index;
      st.time = 0;
      st.player.power = true;
      st.player.mode = 'play';
      st.player.isPlaying = true;
    });
  }

  async moveQueueItem(playerId: string, fromIndex: number, toIndex: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= st.queue.length ||
        toIndex >= st.queue.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const next = [...st.queue];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      if (st.curIndex === fromIndex) {
        st.curIndex = toIndex;
      } else if (fromIndex < st.curIndex && toIndex >= st.curIndex) {
        st.curIndex -= 1;
      } else if (fromIndex > st.curIndex && toIndex <= st.curIndex) {
        st.curIndex += 1;
      }
      st.queue = reindexTracks(next);
    });
  }

  async removeQueueIndex(playerId: string, index: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (index < 0 || index >= st.queue.length) return;
      const next = st.queue.filter((_, i) => i !== index);
      st.queue = reindexTracks(next);
      if (next.length === 0) {
        st.curIndex = -1;
        st.time = 0;
        st.player.mode = 'stop';
        st.player.isPlaying = false;
      } else if (index < st.curIndex) {
        st.curIndex -= 1;
      } else if (index === st.curIndex) {
        st.curIndex = Math.min(st.curIndex, next.length - 1);
        st.time = 0;
      }
    });
  }

  async clearQueue(playerId: string): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.queue = [];
      st.curIndex = -1;
      st.time = 0;
      st.player.mode = 'stop';
      st.player.isPlaying = false;
    });
  }

  async saveQueueAsPlaylist(playerId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    const st = this.getState(playerId);
    this.playlists = [
      {
        id: `pl-${Date.now()}`,
        name: trimmed,
        trackIds: st.queue.map((t) => t.id),
      },
      ...this.playlists,
    ];
  }

  // --------------------------------------------------------------------------
  // XMLBrowser / Apps / Radios (Pyrrha, Radio Paradise, TuneIn Simulation)
  // --------------------------------------------------------------------------

  async getAppsAndRadios(): Promise<XmlBrowserItem[]> {
    return [
      {
        id: 'pyrrha',
        name: 'Pyrrha (Pandora)',
        subtitle: 'Adaptive Starfleet Stations & Seed Search',
        cmd: 'pyrrha',
        kind: 'app',
        type: 'xmlbrowser',
        icon: COVERS.subspaceCyan,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
      {
        id: 'radioparadise',
        name: 'Radio Paradise (FLAC)',
        subtitle: 'Lossless Subspace Mixes · 16/44.1 FLAC',
        cmd: 'radioparadise',
        kind: 'radio',
        type: 'xmlbrowser',
        icon: COVERS.subspaceGold,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
      {
        id: 'radiotime',
        name: 'TuneIn Subspace Directory',
        subtitle: 'Live Federation & Sector 001 Broadcasts',
        cmd: 'radiotime',
        kind: 'radio',
        type: 'xmlbrowser',
        icon: COVERS.subspaceCyan,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
    ];
  }

  async browseXmlBrowser(
    cmd: string,
    options?: XmlBrowserBrowseOptions,
  ): Promise<XmlBrowserPage> {
    const searchTerm = options?.searchTerm?.trim();

    if (cmd === 'pyrrha') {
      if (searchTerm) {
        return {
          cmd,
          title: `PYRRHA SEARCH // ${searchTerm.toUpperCase()}`,
          itemId: options?.itemId,
          searchTerm,
          offset: 0,
          total: 2,
          items: [
            {
              id: 'pyrrha-search-1',
              name: `${searchTerm} Radio`,
              subtitle: 'Pyrrha Instant Station · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.subspaceCyan,
              hasItems: false,
              isAudio: true,
              isSearch: false,
            },
            {
              id: 'pyrrha-search-2',
              name: `${searchTerm} Deep Sector Cuts`,
              subtitle: 'Pyrrha Curated Channel · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.tngSuite,
              hasItems: false,
              isAudio: true,
              isSearch: false,
            },
          ],
        };
      }

      return {
        cmd,
        title: 'PYRRHA // PANDORA STATIONS',
        itemId: options?.itemId,
        offset: 0,
        total: 4,
        items: [
          {
            id: 'pyrrha-search',
            name: 'Search & Create Station...',
            subtitle: 'Enter composer, artist, or genre seed',
            cmd,
            kind: 'item',
            type: 'search',
            icon: COVERS.subspaceCyan,
            hasItems: true,
            isAudio: false,
            isSearch: true,
            inputPrompt: 'Enter artist or genre seed for Pyrrha',
          },
          {
            id: 'pyrrha-st-1',
            name: 'Jerry Goldsmith Symphonic Radio',
            subtitle: 'Pyrrha Station · AAC 192kbps',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tngSuite,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'pyrrha-st-2',
            name: 'Ten Forward Late Night Jazz Radio',
            subtitle: 'Pyrrha Station · AAC 192kbps',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tenForward,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'pyrrha-st-3',
            name: 'Stellar Cartography Ambient Radio',
            subtitle: 'Pyrrha Station · AAC 192kbps',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.subspaceHarmonics,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
        ],
      };
    }

    if (cmd === 'radioparadise') {
      const rpMixes: XmlBrowserItem[] = [
        {
          id: 'rp-main',
          name: 'Radio Paradise — Main Mix (FLAC)',
          subtitle: 'Eclectic Rock, Jazz & Electronica · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.subspaceGold,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/flac',
        },
        {
          id: 'rp-mellow',
          name: 'Radio Paradise — Mellow Mix (FLAC)',
          subtitle: 'Ready Room Acoustic & Late-Watch · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.innerLight,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/mellow-flac',
        },
        {
          id: 'rp-rock',
          name: 'Radio Paradise — Rock Mix (FLAC)',
          subtitle: 'High-Energy Impulse Reference · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.firstContact,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/rock-flac',
        },
        {
          id: 'rp-global',
          name: 'Radio Paradise — Global Mix (FLAC)',
          subtitle: 'Federation Worlds & Instrumental · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.subspaceHarmonics,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/global-flac',
        },
      ];

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matched = rpMixes.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.subtitle ?? '').toLowerCase().includes(q),
        );
        const results =
          matched.length > 0
            ? matched
            : [
                {
                  id: 'rp-search-fallback',
                  name: `Radio Paradise — ${searchTerm} Curated Stream (FLAC)`,
                  subtitle: 'Lossless FLAC Stream · 16-bit/44.1kHz',
                  cmd,
                  kind: 'item' as const,
                  type: 'audio',
                  style: 'itemplay',
                  icon: COVERS.subspaceGold,
                  hasItems: false,
                  isAudio: true,
                  isSearch: false,
                },
              ];
        return {
          cmd,
          title: `RADIO PARADISE // ${searchTerm.toUpperCase()}`,
          itemId: options?.itemId,
          searchTerm,
          offset: 0,
          total: results.length,
          items: results,
        };
      }

      return {
        cmd,
        title: 'RADIO PARADISE // LOSSLESS FLAC MIXES',
        itemId: options?.itemId,
        offset: 0,
        total: rpMixes.length + 1,
        items: [
          {
            id: 'rp-search',
            name: 'Filter Radio Paradise Mixes...',
            subtitle: 'Search by mood or genre',
            cmd,
            kind: 'item',
            type: 'search',
            icon: COVERS.subspaceGold,
            hasItems: true,
            isAudio: false,
            isSearch: true,
            inputPrompt: 'Search Radio Paradise mixes (e.g. Mellow, Rock)',
          },
          ...rpMixes,
        ],
      };
    }

    // TuneIn / radiotime
    if (searchTerm) {
      return {
        cmd,
        title: `TUNEIN SEARCH // ${searchTerm.toUpperCase()}`,
        itemId: options?.itemId,
        searchTerm,
        offset: 0,
        total: 2,
        items: [
          {
            id: 'rt-search-1',
            name: `${searchTerm} Subspace FM — Sector 001`,
            subtitle: 'TuneIn Live Stream · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.subspaceCyan,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-search-2',
            name: `${searchTerm} Federation Lounge`,
            subtitle: 'TuneIn Curated Relay · 320kbps AAC',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.subspaceGold,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
        ],
      };
    }

    if (options?.itemId === 'rt-jazz') {
      return {
        cmd,
        title: 'TUNEIN // SECTOR 001 JAZZ & SYMPHONIC',
        itemId: options.itemId,
        offset: 0,
        total: 3,
        items: [
          {
            id: 'rt-sf-jazz',
            name: 'Starfleet Academy Jazz 88.3 FM',
            subtitle: 'San Francisco Sector 001 · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tenForward,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-venice',
            name: 'Venice Classic Radio Italia',
            subtitle: 'Audiophile Symphonic & Chamber · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.innerLight,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-fip',
            name: 'FIP Paris — Eclectic Earth Relay',
            subtitle: 'Radio France Hi-Bitrate Stream · 192kbps AAC',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.holodeck47,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
        ],
      };
    }

    return {
      cmd,
      title: 'TUNEIN // SUBSPACE RADIO DIRECTORY',
      itemId: options?.itemId,
      searchTerm,
      offset: 0,
      total: 3,
      items: [
        {
          id: 'rt-search',
          name: 'Search Live Stations...',
          subtitle: 'Find callsigns, sectors, or genres',
          cmd,
          kind: 'item',
          type: 'search',
          icon: COVERS.subspaceCyan,
          hasItems: true,
          isAudio: false,
          isSearch: true,
          inputPrompt: 'Enter station callsign or genre for TuneIn',
        },
        {
          id: 'rt-jazz',
          name: 'Sector 001 Jazz & Symphonic',
          subtitle: '3 curated live subspace broadcasts',
          cmd,
          kind: 'item',
          type: 'link',
          icon: COVERS.subspaceCyan,
          hasItems: true,
          isAudio: false,
          isSearch: false,
        },
        {
          id: 'rt-rp-flac',
          name: 'Radio Paradise (Main Mix FLAC)',
          subtitle: 'Lossless Listener-Supported Stream · 16-bit/44.1kHz',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.subspaceGold,
          hasItems: false,
          isAudio: true,
          isSearch: false,
        },
      ],
    };
  }

  async executeXmlBrowserAction(
    playerId: string,
    item: XmlBrowserItem,
    action: XmlBrowserActionKind,
    searchTerm?: string,
  ): Promise<XmlBrowserPage | void> {
    if (action === 'go' && (item.hasItems || item.isSearch)) {
      return this.browseXmlBrowser(item.cmd, {
        playerId,
        itemId: item.kind === 'item' ? item.id : undefined,
        searchTerm,
      });
    }

    const isLosslessRadio =
      item.cmd === 'radioparadise' || item.id === 'rt-rp-flac';
    const artistLabel =
      item.cmd === 'pyrrha'
        ? 'Pyrrha / Pandora'
        : item.cmd === 'radioparadise'
          ? 'Radio Paradise'
          : 'TuneIn Subspace Relay';

    const streamTrack = makeTrack({
      id: `xml-${item.cmd}-${item.id}`,
      title: item.name,
      artist: artistLabel,
      artistId: `xml-${item.cmd}`,
      album: item.subtitle ?? 'SUBSPACE COMMS RELAY',
      albumId: `xml-alb-${item.cmd}`,
      genre: 'Subspace Radio',
      year: 2370,
      trackNumber: 1,
      duration: 0,
      artworkUrl: item.icon ?? (isLosslessRadio ? COVERS.subspaceGold : COVERS.subspaceCyan),
      type: isLosslessRadio ? 'flc' : item.cmd === 'pyrrha' ? 'aac' : 'mp3',
      bitrate: isLosslessRadio ? '980kbps' : item.cmd === 'pyrrha' ? '192kbps' : '256kbps',
      sampleRate: 44100,
      sampleSize: 16,
      remote: true,
    });

    const queueCmd: QueueCommand =
      action === 'add' ? 'add' : action === 'insert' ? 'insert' : 'load';
    this.applyQueueTracks(playerId, [streamTrack], queueCmd, 0);
  }

  // --------------------------------------------------------------------------
  // Raw CLI / JSON-RPC Mainframe Diagnostics Simulation
  // --------------------------------------------------------------------------

  async executeRawCli(
    rawInput: string,
    options?: ParseCliOptions,
  ): Promise<RawCliExecutionResult> {
    const startedAt = Date.now();
    const parsed = parseCliCommand(rawInput, options);
    const result = await this.rawRequest<RawRecord>(parsed.playerId, parsed.command);
    return {
      playerId: parsed.playerId,
      command: parsed.command,
      result,
      durationMs: Math.max(1, Date.now() - startedAt),
      ...(parsed.warning ? { warning: parsed.warning } : {}),
    };
  }

  async rawRequest<T = RawRecord>(playerId: string, command: LmsRpcCommand): Promise<T> {
    const verb = String(command[0] ?? '').toLowerCase();
    const arg1 = String(command[1] ?? '').toLowerCase();
    const arg2 = String(command[2] ?? '');

    if (verb === 'version') {
      return { _version: '9.0.2-LCARS-SIM' } as unknown as T;
    }
    if (verb === 'serverstatus') {
      const s = await this.getServerStatus();
      return {
        version: s.serverVersion,
        uuid: s.serverUuid,
        'info total songs': s.libraryStats.totalTracks,
        'info total albums': s.libraryStats.totalAlbums,
        'info total artists': s.libraryStats.totalArtists,
        'info total genres': s.libraryStats.totalGenres,
        player_count: s.players.length,
        players_loop: s.players.map((p) => ({
          playerid: p.id,
          name: p.name,
          model: p.model,
          connected: p.connected ? 1 : 0,
          power: p.power ? 1 : 0,
          isplaying: p.isPlaying ? 1 : 0,
        })),
      } as unknown as T;
    }
    if (verb === 'players') {
      const players = await this.getPlayers();
      return { count: players.length, players_loop: players } as unknown as T;
    }
    if (verb === 'status') {
      const st = await this.getPlayerStatus(playerId || Array.from(this.states.keys())[0]);
      return {
        player_name: st.playerName,
        mode: st.mode,
        power: st.power ? 1 : 0,
        time: Number(st.time.toFixed(1)),
        duration: st.duration,
        'mixer volume': st.muted ? -st.volume : st.volume,
        playlist_tracks: st.playlistTracks,
        playlist_cur_index: st.playlistCurIndex,
        sync_master: st.syncMaster,
        sync_slaves: st.syncSlaves.join(','),
        current_track: st.currentTrack?.title ?? null,
      } as unknown as T;
    }
    if (verb === 'play' || verb === 'pause' || verb === 'stop') {
      const action: PlaybackAction =
        verb === 'play' ? 'play' : verb === 'stop' ? 'stop' : arg1 === '1' ? 'pause' : 'toggle';
      await this.playbackControl(playerId, action);
      return { ok: true, mode: this.getState(playerId).player.mode } as unknown as T;
    }
    if (verb === 'mixer' && arg1 === 'volume' && arg2) {
      if (arg2 === '?') {
        return { _volume: this.getState(playerId).player.volume } as unknown as T;
      }
      if (arg2.startsWith('+') || arg2.startsWith('-')) {
        await this.adjustVolume(playerId, Number(arg2));
      } else {
        await this.setVolume(playerId, Number(arg2));
      }
      return { _volume: this.getState(playerId).player.volume } as unknown as T;
    }
    if (verb === 'mixer' && arg1 === 'muting') {
      await this.setMute(playerId, arg2 === '1' ? true : arg2 === '0' ? false : 'toggle');
      return { _muting: this.getState(playerId).player.muted ? 1 : 0 } as unknown as T;
    }
    if (verb === 'sync' && arg1) {
      if (arg1 === '-') {
        await this.unsyncPlayer(playerId);
      } else {
        await this.syncPlayers(playerId, String(command[1]));
      }
      return { ok: true, sync: command[1] } as unknown as T;
    }
    if (verb === 'sleep' && arg1 !== '') {
      await this.setSleepTimer(playerId, Number(command[1]));
      return { sleep: Number(command[1]) } as unknown as T;
    }
    if (verb === 'rescan' || verb === 'wipecache') {
      await this.triggerRescan(verb === 'wipecache' ? 'wipecache' : 'rescan');
      return { rescan: 1, mode: verb } as unknown as T;
    }
    if (verb === 'rescanprogress') {
      const p = await this.getRescanProgress();
      return {
        rescan: p.rescanning ? 1 : 0,
        totaltime: p.totalTime ?? '00:00:00',
        steps: p.steps.map((s) => s.name).join(','),
        ...Object.fromEntries(p.steps.map((s) => [s.name, s.progress])),
      } as unknown as T;
    }
    if (verb === 'albums') {
      const res = await this.getAlbums({ limit: Number(command[2]) || 20 });
      return { count: res.total, albums_loop: res.items } as unknown as T;
    }
    if (verb === 'artists') {
      const res = await this.getArtists(0, Number(command[2]) || 20);
      return { count: res.total, artists_loop: res.items } as unknown as T;
    }
    if (verb === 'apps' || verb === 'radios') {
      const all = await this.getAppsAndRadios();
      const filtered = all.filter((i) => (verb === 'apps' ? i.kind === 'app' : i.kind === 'radio'));
      return { count: filtered.length, [`${verb}s_loop`]: filtered } as unknown as T;
    }

    return {
      simulated: true,
      playerId,
      command,
      note: 'LCARS 47 ENTERPRISE-D SIMULATION CORE ACKNOWLEDGED COMMAND',
    } as unknown as T;
  }
}
