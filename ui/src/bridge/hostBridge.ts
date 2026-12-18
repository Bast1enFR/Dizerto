import type {
  AlbumSummary,
  AudioFrame,
  DeezerUser,
  LyricsData,
  PlayerState,
  PlaylistSummary,
  SmartMixItem,
  Track,
} from '../types/deezer';

export type HostInboundMessage =
  | { type: 'auth:status'; loggedIn: boolean; user?: DeezerUser }
  | { type: 'player:state'; state: PlayerState }
  | { type: 'audio:frame'; frame: AudioFrame }
  | { type: 'library:favorites'; tracks: Track[] }
  | { type: 'library:playlists'; playlists: PlaylistSummary[] }
  | { type: 'library:albums'; albums: AlbumSummary[] }
  | { type: 'library:mixes'; mixes: SmartMixItem[] }
  | { type: 'playlist:tracks'; playlistId: string; tracks: Track[] }
  | { type: 'album:tracks'; albumId: string; tracks: Track[] }
  | { type: 'search:results'; query: string; tracks: Track[]; albums: AlbumSummary[]; playlists: PlaylistSummary[] }
  | { type: 'lyrics:data'; lyrics: LyricsData }
  | { type: 'window:state'; isMaximized: boolean; isFullscreen: boolean; isPinned: boolean; isMini?: boolean; deezerVisible: boolean }
  | { type: 'host:toast'; message: string };

type Listener = (msg: HostInboundMessage) => void;

interface ChromeWebView {
  postMessage: (msg: unknown) => void;
  addEventListener: (event: 'message', handler: (ev: { data: unknown }) => void) => void;
  removeEventListener: (event: 'message', handler: (ev: { data: unknown }) => void) => void;
}

declare global {
  interface Window {
    chrome?: {
      webview?: ChromeWebView;
    };
  }
}

class HostBridge {
  private listeners = new Set<Listener>();
  private initialized = false;
  private mockTimer: number | null = null;
  private mockPlaying = true;
  private mockPos = 42;

  public get isHostAttached(): boolean {
    return Boolean(window.chrome?.webview);
  }

  public init() {
    if (this.initialized) return;
    this.initialized = true;

    const webview = window.chrome?.webview;
    if (webview) {
      webview.addEventListener('message', (ev) => {
        try {
          const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          if (data && typeof data === 'object' && 'type' in data) {
            this.emit(data as HostInboundMessage);
          }
        } catch {
          // Ignore malformed message
        }
      });
      this.send('ui:ready');
    } else {
      // Browser preview fallback mode
      this.startDevPreviewMock();
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(msg: HostInboundMessage) {
    this.listeners.forEach((fn) => fn(msg));
  }

  public send(type: string, payload: Record<string, unknown> = {}) {
    const webview = window.chrome?.webview;
    if (webview) {
      webview.postMessage({ type, ...payload });
      return;
    }
    this.handleMockCommand(type, payload);
  }

  private handleMockCommand(type: string, payload: Record<string, unknown>) {
    if (type === 'player:toggle') {
      this.mockPlaying = !this.mockPlaying;
    } else if (type === 'player:seek' && typeof payload.position === 'number') {
      this.mockPos = payload.position;
    }
  }

  private startDevPreviewMock() {
    const sampleTracks: Track[] = [
      {
        id: '3135556',
        title: 'Harder, Better, Faster, Stronger',
        artist: 'Daft Punk',
        album: 'Discovery',
        duration: 224,
        coverSmall: 'https://e-cdns-images.dzcdn.net/images/cover/2e018122cb56986277102d2041a592c8/250x250-000000-80-0-0.jpg',
        coverLarge: 'https://e-cdns-images.dzcdn.net/images/cover/2e018122cb56986277102d2041a592c8/1000x1000-000000-80-0-0.jpg',
        liked: true,
        quality: 'FLAC',
      },
      {
        id: '916424',
        title: 'Midnight City',
        artist: 'M83',
        album: "Hurry Up, We're Dreaming",
        duration: 243,
        coverSmall: 'https://e-cdns-images.dzcdn.net/images/cover/610a6302277d277426966b8eb9b64db9/250x250-000000-80-0-0.jpg',
        coverLarge: 'https://e-cdns-images.dzcdn.net/images/cover/610a6302277d277426966b8eb9b64db9/1000x1000-000000-80-0-0.jpg',
        liked: false,
        quality: 'FLAC',
      },
    ];

    window.setTimeout(() => {
      this.emit({
        type: 'auth:status',
        loggedIn: true,
        user: { id: 'demo', name: 'Mode Aperçu', isHiFi: true },
      });
      this.emit({ type: 'library:favorites', tracks: sampleTracks });
      this.emit({
        type: 'library:mixes',
        mixes: [
          { id: 'flow', title: 'Mon Flow', subtitle: 'Mix infini sur mesure', type: 'flow' },
          { id: 'chill', title: 'Chill & Nocturne', subtitle: 'Ambiance fluide', type: 'mix' },
        ],
      });
      this.emit({
        type: 'player:state',
        state: {
          isPlaying: this.mockPlaying,
          position: this.mockPos,
          duration: 224,
          volume: 0.78,
          shuffle: false,
          repeat: 0,
          currentTrack: sampleTracks[0],
          queue: sampleTracks,
          queueIndex: 0,
          audioQuality: 'FLAC',
        },
      });
      this.emit({
        type: 'lyrics:data',
        lyrics: {
          trackId: '3135556',
          synced: true,
          source: 'Preview',
          lines: [
            { timeMs: 38000, durationMs: 3500, text: 'Work it, make it, do it, makes us' },
            { timeMs: 41500, durationMs: 3500, text: 'Harder, better, faster, stronger' },
            { timeMs: 45000, durationMs: 3500, text: 'More than, hour, hour, never' },
            { timeMs: 48500, durationMs: 3500, text: 'Ever, after, work is, over' },
          ],
        },
      });
    }, 150);

    let t = 0;
    this.mockTimer = window.setInterval(() => {
      t += 0.05;
      if (this.mockPlaying) {
        this.mockPos = (this.mockPos + 0.05) % 224;
      }
      const pulse = this.mockPlaying ? 0.35 + 0.3 * Math.max(0, Math.sin(t * 6.5)) : 0;
      const bands = Array.from({ length: 48 }, (_, i) =>
        this.mockPlaying
          ? Math.min(1, Math.max(0.03, (1 - i / 55) * pulse + 0.14 * Math.sin(t * 4 + i * 0.4)))
          : 0
      );
      this.emit({
        type: 'audio:frame',
        frame: {
          sub: pulse * 0.8,
          bass: pulse * 0.9,
          mid: pulse * 0.45,
          high: pulse * 0.28,
          kick: Math.sin(t * 6.5) > 0.92 && this.mockPlaying ? 0.9 : 0,
          rms: pulse * 0.6,
          bands,
        },
      });
    }, 50);
  }

  public dispose() {
    if (this.mockTimer !== null) {
      clearInterval(this.mockTimer);
      this.mockTimer = null;
    }
  }
}

export const hostBridge = new HostBridge();
