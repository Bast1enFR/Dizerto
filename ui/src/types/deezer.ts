export type VisualPreset =
  | 'lava' | 'mesh' | 'halo' | 'aurora' | 'dunes' | 'bokeh'
  | 'rain' | 'ocean' | 'synth' | 'mist'
  | 'fireworks' | 'inferno' | 'storm' | 'laser' | 'woofer' | 'retro';

export type AutoHideSeconds = 0 | 5 | 10;

export type LibraryTab = 'flow' | 'favorites' | 'playlists' | 'albums' | 'search' | 'queue';

export interface DeezerUser {
  id: string;
  name: string;
  avatarUrl?: string;
  isHiFi?: boolean;
  lovedPlaylistId?: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  albumId?: string;
  duration: number; // seconds
  coverSmall: string;
  coverLarge: string;
  liked?: boolean;
  quality?: 'FLAC' | 'HQ' | 'STD';
  addedAt?: number; // unix, date d'ajout dans la playlist
}

export interface PlaylistSummary {
  id: string;
  title: string;
  nbTracks: number;
  cover: string;
  creator?: string;
  isLoved?: boolean;
}

export interface AlbumSummary {
  id: string;
  title: string;
  artist: string;
  nbTracks?: number;
  cover: string;
}

export interface SmartMixItem {
  id: string;
  title: string;
  subtitle: string;
  type: 'flow' | 'mix' | 'radio';
  cover?: string;
  accent?: string;
}

export interface PlayerState {
  isPlaying: boolean;
  position: number; // seconds
  duration: number; // seconds
  volume: number; // 0..1
  shuffle: boolean;
  repeat: 0 | 1 | 2; // 0=off, 1=all, 2=one
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  audioQuality?: string;
}

export interface AudioFrame {
  sub: number;
  bass: number;
  mid: number;
  high: number;
  kick: number;
  rms: number;
  bands: number[]; // length 48, 0..1
}

export interface LyricLine {
  timeMs: number;
  durationMs: number;
  text: string;
}

export interface LyricsData {
  trackId: string;
  synced: boolean;
  lines: LyricLine[];
  source?: string;
}

export type EcoMode = 'auto' | 'on' | 'off';

export type AutoPresetMode = 'off' | 'track' | 'mood';

export interface VisualSettings {
  preset: VisualPreset;
  intensity: number; // 0 .. 2.5
  brightness: number; // 0.3 .. 1
  eco: EcoMode;
  autoPreset: AutoPresetMode;
  bassBoost: boolean;
  closeToTray: boolean;
  language: 'fr' | 'en';
  showLyricsInZen: boolean;
  collapseOnPlay: boolean;
  autoHideSeconds: AutoHideSeconds;
  lowSpec: boolean; // PC peu puissant : moins d'effets
}

export type SleepTimer =
  | { mode: 'time'; end: number }
  | { mode: 'track'; trackId: string }
  | null;
