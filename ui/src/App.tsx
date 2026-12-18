import { useCallback, useEffect, useRef, useState } from 'react';
import { hostBridge } from './bridge/hostBridge';
import { BottomGlassDock } from './components/BottomGlassDock';
import { LavaLampCanvas } from './components/LavaLampCanvas';
import { LibraryDrawer } from './components/LibraryDrawer';
import { LoginWelcomeCard } from './components/LoginWelcomeCard';
import { LyricsOverlay } from './components/LyricsOverlay';
import { MiniPlayer } from './components/MiniPlayer';
import { StatsPanel } from './components/StatsPanel';
import { TopWindowBar } from './components/TopWindowBar';

function sameTracks(a: Track[] | undefined, b: Track[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((t, i) => t.id === b[i].id && t.liked === b[i].liked);
}
import type { MusicStats } from './components/LavaLampCanvas';
import { addHistory } from './utils/history';
import type {
  AlbumSummary,
  AudioFrame,
  DeezerUser,
  LibraryTab,
  LyricsData,
  PlayerState,
  PlaylistSummary,
  SleepTimer,
  SmartMixItem,
  Track,
  VisualPreset,
  VisualSettings,
} from './types/deezer';
import { DEFAULT_PALETTE, extractPaletteFromCover, type Palette4 } from './utils/colorPalette';
import { setLanguage, SYSTEM_LANGUAGE, t } from './i18n';
import { Music2 } from 'lucide-react';
import { CALM_PRESETS, ENERGETIC_PRESETS, VISUAL_PRESET_IDS } from './visuals/shaders';

const RESUME_KEY = 'deezerto.resume.v1';
// Seuil de densité de kicks au-delà duquel un morceau est jugé énergique
const ENERGETIC_KICKS = 0.06;
const SLEEP_FADE_MS = 20000;

function pickOther(list: VisualPreset[], current: VisualPreset): VisualPreset {
  const pool = list.filter((p) => p !== current);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : current;
}

const STORAGE_KEY = 'deezerto.visual.v2';

const DEFAULT_VISUAL: VisualSettings = {
  preset: 'lava',
  intensity: 1.3,
  brightness: 1,
  eco: 'auto',
  autoPreset: 'off',
  bassBoost: false,
  closeToTray: true,
  language: SYSTEM_LANGUAGE,
  showLyricsInZen: false,
  collapseOnPlay: true,
  autoHideSeconds: 0,
  lowSpec: false,
};

function loadVisualSettings(): VisualSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VISUAL;
    const saved = { ...DEFAULT_VISUAL, ...JSON.parse(raw) } as VisualSettings;
    // Ancien nom de fond enregistré : retour au fond par défaut
    if (!VISUAL_PRESET_IDS.includes(saved.preset)) saved.preset = DEFAULT_VISUAL.preset;
    return saved;
  } catch {
    return DEFAULT_VISUAL;
  }
}

const EMPTY_AUDIO: AudioFrame = {
  sub: 0,
  bass: 0,
  mid: 0,
  high: 0,
  kick: 0,
  rms: 0,
  bands: new Array(48).fill(0),
};

const INITIAL_PLAYER: PlayerState = {
  isPlaying: false,
  position: 0,
  duration: 0,
  volume: 0.85,
  shuffle: false,
  repeat: 0,
  currentTrack: null,
  queue: [],
  queueIndex: 0,
};

export function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [user, setUser] = useState<DeezerUser | null>(null);
  const [player, setPlayer] = useState<PlayerState>(INITIAL_PLAYER);
  const [palette, setPalette] = useState<Palette4>(DEFAULT_PALETTE);
  const [visual, setVisual] = useState<VisualSettings>(loadVisualSettings);
  setLanguage(visual.language);

  const [libraryOpen, setLibraryOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<LibraryTab>('flow');
  const [lyricsOpen, setLyricsOpen] = useState(false);

  const [isZenMode, setIsZenMode] = useState(false);
  const [zenPeekDock, setZenPeekDock] = useState(false);
  const [autoHidden, setAutoHidden] = useState(false);

  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isMini, setIsMini] = useState(false);

  const [karaoke, setKaraoke] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [sleep, setSleep] = useState<SleepTimer>(null);
  const [resumeOffer, setResumeOffer] = useState<{ track: Track; position: number } | null>(null);
  const [onBattery, setOnBattery] = useState(false);

  const [favorites, setFavorites] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [mixes, setMixes] = useState<SmartMixItem[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistSummary | null>(null);
  const [selectedPlaylistTracks, setSelectedPlaylistTracks] = useState<Track[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumSummary | null>(null);
  const [selectedAlbumTracks, setSelectedAlbumTracks] = useState<Track[]>([]);
  const [searchResults, setSearchResults] = useState<{
    tracks: Track[];
    albums: AlbumSummary[];
    playlists: PlaylistSummary[];
  }>({ tracks: [], albums: [], playlists: [] });
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const audioFrameRef = useRef<AudioFrame>({ ...EMPTY_AUDIO, bands: [...EMPTY_AUDIO.bands] });
  const lastCoverRef = useRef<string>('');
  const lastLyricsTrackRef = useRef<string>('');
  const zenPeekTimerRef = useRef<number | null>(null);
  const autoHideTimerRef = useRef<number | null>(null);
  const statsRef = useRef<MusicStats>({ bpm: 0, energy: 0 });
  const listenRef = useRef<{ track: Track | null; sec: number }>({ track: null, sec: 0 });
  const pendingSeekRef = useRef<{ id: string; position: number } | null>(null);
  const sleepFadeRef = useRef<number | null>(null);
  const playerRef = useRef<PlayerState>(INITIAL_PLAYER);
  playerRef.current = player;

  const updateVisual = useCallback((patch: Partial<VisualSettings>) => {
    setVisual((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  // Subscribe to C# Host Bridge
  useEffect(() => {
    hostBridge.init();
    const unsub = hostBridge.subscribe((msg) => {
      switch (msg.type) {
        case 'auth:status':
          setLoggedIn(msg.loggedIn);
          setUser(msg.user ?? null);
          break;
        case 'player:state':
          // Garde la même file si rien n'a changé, pour ne pas redessiner la bibliothèque
          setPlayer((prev) =>
            sameTracks(prev.queue, msg.state.queue) ? { ...msg.state, queue: prev.queue } : msg.state
          );
          break;
        case 'audio:frame':
          audioFrameRef.current = msg.frame;
          break;
        case 'library:favorites':
          setFavorites(msg.tracks);
          break;
        case 'library:playlists':
          setPlaylists(msg.playlists);
          break;
        case 'library:albums':
          setAlbums(msg.albums);
          break;
        case 'library:mixes':
          setMixes(msg.mixes);
          break;
        case 'playlist:tracks':
          setSelectedPlaylistTracks(msg.tracks);
          break;
        case 'album:tracks':
          setSelectedAlbumTracks(msg.tracks);
          break;
        case 'search:results':
          setSearchResults({
            tracks: msg.tracks,
            albums: msg.albums,
            playlists: msg.playlists,
          });
          break;
        case 'lyrics:data':
          setLyrics(msg.lyrics);
          break;
        case 'window:state':
          setIsMaximized(msg.isMaximized);
          setIsFullscreen(msg.isFullscreen);
          setIsPinned(msg.isPinned);
          setIsMini(Boolean(msg.isMini));
          break;
        case 'host:toast':
          showToast(t(msg.message));
          break;
      }
    });
    return () => {
      unsub();
      hostBridge.dispose();
    };
  }, [showToast]);

  // Extract palette & request lyrics whenever current track changes
  useEffect(() => {
    const track = player.currentTrack;
    if (!track) return;

    const coverUrl = track.coverLarge || track.coverSmall;
    if (coverUrl && coverUrl !== lastCoverRef.current) {
      lastCoverRef.current = coverUrl;
      extractPaletteFromCover(coverUrl).then((pal) => {
        if (lastCoverRef.current === coverUrl) {
          setPalette(pal);
        }
      });
    }

    if (track.id && track.id !== lastLyricsTrackRef.current) {
      lastLyricsTrackRef.current = track.id;
      setLyrics(null);
      hostBridge.send('deezer:getLyrics', {
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
      });
    }
  }, [player.currentTrack]);

  // Smooth local position interpolation while playing
  useEffect(() => {
    if (!player.isPlaying || visual.lowSpec) return;
    const id = window.setInterval(() => {
      setPlayer((prev) => {
        if (!prev.isPlaying) return prev;
        const maxDur = Math.max(1, prev.duration || prev.currentTrack?.duration || 1);
        return {
          ...prev,
          position: Math.min(maxDur, prev.position + 0.1),
        };
      });
    }, 100);
    return () => clearInterval(id);
  }, [player.isPlaying, visual.lowSpec]);

  // Écran de lancement, retiré après son animation
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setSplash(false), 1400);
    return () => clearTimeout(id);
  }, []);

  const visualRef = useRef(visual);
  visualRef.current = visual;

  // Réglages qui vivent côté Windows ou dans la page Deezer
  useEffect(() => {
    hostBridge.send('settings:closeToTray', { enabled: visual.closeToTray });
  }, [visual.closeToTray]);

  useEffect(() => {
    hostBridge.send('settings:language', { language: visual.language });
  }, [visual.language]);

  useEffect(() => {
    if (loggedIn) hostBridge.send('deezer:bassBoost', { enabled: visual.bassBoost });
  }, [visual.bassBoost, loggedIn]);

  // Sur batterie ou sur secteur
  useEffect(() => {
    type Battery = EventTarget & { charging: boolean };
    const nav = navigator as Navigator & { getBattery?: () => Promise<Battery> };
    let bat: Battery | null = null;
    const update = () => bat && setOnBattery(!bat.charging);
    nav.getBattery?.()
      .then((b) => {
        bat = b;
        update();
        b.addEventListener('chargingchange', update);
      })
      .catch(() => {});
    return () => bat?.removeEventListener('chargingchange', update);
  }, []);

  // Historique d'écoute et point de reprise
  useEffect(() => {
    const saveListen = () => {
      const l = listenRef.current;
      if (l.track && l.sec >= 30) {
        addHistory({
          id: l.track.id,
          title: l.track.title,
          artist: l.track.artist,
          cover: l.track.coverSmall,
          ts: Date.now(),
          sec: l.sec,
        });
      }
    };
    const id = window.setInterval(() => {
      const p = playerRef.current;
      const cur = p.currentTrack;
      const l = listenRef.current;
      if (cur?.id !== l.track?.id) {
        saveListen();
        listenRef.current = { track: cur, sec: 0 };
      } else if (cur && p.isPlaying) {
        l.sec += 1;
        if (l.sec % 5 === 0) {
          try {
            localStorage.setItem(RESUME_KEY, JSON.stringify({ track: cur, position: p.position }));
          } catch {
            // Stockage plein : pas de reprise
          }
        }
      }
    }, 1000);
    window.addEventListener('beforeunload', saveListen);
    return () => {
      clearInterval(id);
      window.removeEventListener('beforeunload', saveListen);
    };
  }, []);

  // Proposer de reprendre si rien ne joue au démarrage
  useEffect(() => {
    if (!loggedIn) return;
    const id = window.setTimeout(() => {
      if (playerRef.current.currentTrack) return;
      try {
        const raw = localStorage.getItem(RESUME_KEY);
        if (raw) setResumeOffer(JSON.parse(raw));
      } catch {
        // Point de reprise illisible
      }
    }, 5000);
    return () => clearTimeout(id);
  }, [loggedIn]);

  useEffect(() => {
    if (player.isPlaying) setResumeOffer(null);
    const ps = pendingSeekRef.current;
    if (ps && player.currentTrack?.id === ps.id && player.isPlaying && player.duration > 0) {
      pendingSeekRef.current = null;
      hostBridge.send('player:seek', { position: ps.position, duration: player.duration });
    }
  }, [player]);

  const resumePlayback = () => {
    if (!resumeOffer) return;
    pendingSeekRef.current = { id: resumeOffer.track.id, position: resumeOffer.position };
    hostBridge.send('deezer:playTracks', { trackIds: [resumeOffer.track.id], startIndex: 0 });
    setResumeOffer(null);
  };

  // Minuteur de sommeil : baisse du volume puis pause
  const changeSleep = useCallback((s: SleepTimer) => {
    if (sleepFadeRef.current !== null) {
      hostBridge.send('player:volume', { volume: sleepFadeRef.current });
      sleepFadeRef.current = null;
    }
    setSleep(s);
  }, []);

  useEffect(() => {
    if (!sleep) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      let remaining: number;
      if (sleep.mode === 'time') remaining = sleep.end - Date.now();
      else if (p.currentTrack?.id !== sleep.trackId) remaining = 0;
      else remaining = (Math.max(1, p.duration) - p.position) * 1000;
      if (remaining > SLEEP_FADE_MS) return;

      if (sleepFadeRef.current === null) sleepFadeRef.current = p.volume;
      const v0 = sleepFadeRef.current;
      if (remaining <= 400) {
        hostBridge.send('player:pause');
        window.setTimeout(() => hostBridge.send('player:volume', { volume: v0 }), 1500);
        sleepFadeRef.current = null;
        setSleep(null);
        showToast(t('Minuteur terminé, la musique est en pause'));
      } else {
        hostBridge.send('player:volume', { volume: (v0 * remaining) / SLEEP_FADE_MS });
      }
    }, 500);
    return () => clearInterval(id);
  }, [sleep, showToast]);

  // Fond choisi tout seul : à chaque titre, ou selon l'énergie mesurée
  useEffect(() => {
    const id = player.currentTrack?.id;
    if (!id || visual.autoPreset === 'off') return;
    if (visual.autoPreset === 'track') {
      updateVisual({ preset: pickOther(VISUAL_PRESET_IDS, visualRef.current.preset) });
      return;
    }
    const t = window.setTimeout(() => {
      const list = statsRef.current.energy > ENERGETIC_KICKS ? ENERGETIC_PRESETS : CALM_PRESETS;
      const cur = visualRef.current.preset;
      if (!list.includes(cur)) updateVisual({ preset: pickOther(list, cur) });
    }, 12000);
    return () => clearTimeout(t);
  }, [player.currentTrack?.id, visual.autoPreset, updateVisual]);

  // Zen mode mouse-bottom peek & Auto-hide inactivity timer
  useEffect(() => {
    const clearZenPeek = () => {
      if (zenPeekTimerRef.current !== null) {
        clearTimeout(zenPeekTimerRef.current);
        zenPeekTimerRef.current = null;
      }
    };

    const resetAutoHide = () => {
      setAutoHidden(false);
      if (autoHideTimerRef.current !== null) {
        clearTimeout(autoHideTimerRef.current);
        autoHideTimerRef.current = null;
      }
      if (!isZenMode && visual.autoHideSeconds > 0 && loggedIn && !libraryOpen) {
        autoHideTimerRef.current = window.setTimeout(() => {
          setAutoHidden(true);
        }, visual.autoHideSeconds * 1000);
      }
    };

    resetAutoHide();

    const onMouseMove = (e: MouseEvent) => {
      if (isZenMode) {
        const inBottomZone = e.clientY >= window.innerHeight * 0.82;
        if (inBottomZone) {
          setZenPeekDock(true);
          clearZenPeek();
          zenPeekTimerRef.current = window.setTimeout(() => {
            setZenPeekDock(false);
          }, 2600);
        } else if (e.clientY < window.innerHeight * 0.72 && zenPeekDock) {
          setZenPeekDock(false);
          clearZenPeek();
        }
      } else {
        resetAutoHide();
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      clearZenPeek();
      if (autoHideTimerRef.current !== null) {
        clearTimeout(autoHideTimerRef.current);
      }
    };
  }, [isZenMode, zenPeekDock, visual.autoHideSeconds, loggedIn, libraryOpen]);

  // Le karaoké prend toute la place : la bibliothèque se ferme
  const toggleKaraoke = useCallback(() => {
    setKaraoke((k) => {
      if (!k) {
        setLibraryOpen(false);
        setStatsOpen(false);
      }
      return !k;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsZenMode(false);
        setAutoHidden(false);
        setActiveTab('search');
        setLibraryOpen(true);
        return;
      }

      if (e.key === 'F11') {
        e.preventDefault();
        hostBridge.send('window:fullscreen');
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        hostBridge.send('player:toggle');
      } else if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setIsZenMode((z) => {
          const next = !z;
          if (next) setLibraryOpen(false);
          setZenPeekDock(false);
          return next;
        });
      } else if (e.key.toLowerCase() === 'k') {
        toggleKaraoke();
      } else if (e.key === 'Escape') {
        if (statsOpen) {
          setStatsOpen(false);
        } else if (karaoke) {
          setKaraoke(false);
        } else if (isZenMode) {
          setIsZenMode(false);
          setZenPeekDock(false);
        } else if (libraryOpen) {
          setLibraryOpen(false);
        }
      } else if (e.key.toLowerCase() === 'b') {
        setIsZenMode(false);
        setLibraryOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'l') {
        setLyricsOpen((o) => !o);
      } else if (e.key === 'ArrowRight') {
        const dur = Math.max(1, player.duration || 1);
        hostBridge.send('player:seek', {
          position: Math.min(dur, player.position + 5),
          duration: dur,
        });
      } else if (e.key === 'ArrowLeft') {
        const dur = Math.max(1, player.duration || 1);
        hostBridge.send('player:seek', {
          position: Math.max(0, player.position - 5),
          duration: dur,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isZenMode, libraryOpen, player.duration, player.position, statsOpen, karaoke, toggleKaraoke]);

  const handleAfterPlayAction = useCallback(() => {
    if (visual.collapseOnPlay) {
      window.setTimeout(() => {
        setLibraryOpen(false);
      }, 240);
    }
  }, [visual.collapseOnPlay]);
  const closeLibrary = useCallback(() => setLibraryOpen(false), []);

  const uiHidden = isZenMode || autoHidden;
  const showTopBar = !uiHidden;
  const showDock = !uiHidden || (isZenMode && zenPeekDock);
  const showLibrary = loggedIn && libraryOpen && !uiHidden;
  const showLyrics = loggedIn && (karaoke || (lyricsOpen && (!isZenMode || visual.showLyricsInZen)));
  const showAmbientCenter =
    loggedIn &&
    !libraryOpen &&
    !showLyrics &&
    !uiHidden &&
    Boolean(player.currentTrack);
  const eco = visual.eco === 'on' || (visual.eco === 'auto' && onBattery);

  const canvas = (
    <LavaLampCanvas
      palette={palette}
      preset={visual.preset}
      intensity={visual.intensity}
      brightness={visual.brightness}
      eco={eco}
      low={visual.lowSpec}
      audioFrameRef={audioFrameRef}
      statsRef={statsRef}
      isPlaying={player.isPlaying}
    />
  );

  if (isMini) {
    return (
      <div
        className={`view-in ${visual.lowSpec ? 'low-spec' : ''}`}
        style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}
      >
        {canvas}
        <MiniPlayer player={player} />
      </div>
    );
  }

  // Inclinaison de la pochette selon la souris
  const tiltCover = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty('--tilt-x', `${(-y * 14).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--tilt-y', `${(x * 14).toFixed(2)}deg`);
  };
  const resetTilt = (e: React.MouseEvent<HTMLImageElement>) => {
    e.currentTarget.style.setProperty('--tilt-x', '0deg');
    e.currentTarget.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <div
      className={visual.lowSpec ? 'low-spec' : ''}
      style={{ width: '100vw', height: '100vh', position: 'relative' }}
    >
      {canvas}

      {splash && !visual.lowSpec && (
        <div className="app-splash">
          <div className="app-splash-logo">
            <Music2 size={46} />
          </div>
          <div className="app-splash-name">Dizertoo</div>
        </div>
      )}

      {!isMaximized && !isFullscreen &&
        (['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const).map((edge) => (
          <div
            key={edge}
            className={`resize-edge resize-${edge}`}
            onMouseDown={(e) => {
              if (e.button === 0) hostBridge.send('window:resize', { edge });
            }}
          />
        ))}

      <TopWindowBar
        visible={showTopBar}
        user={user}
        loggedIn={loggedIn}
        isMaximized={isMaximized}
        isFullscreen={isFullscreen}
        isPinned={isPinned}
        onToggleFullscreen={() => hostBridge.send('window:fullscreen')}
        onTogglePin={() => hostBridge.send('window:pin')}
        onOpenDeezerWeb={() => hostBridge.send('window:showDeezer', { show: true })}
      />

      {!loggedIn && (
        <LoginWelcomeCard
          onConnectClick={() => hostBridge.send('window:showDeezer', { show: true })}
        />
      )}

      {showAmbientCenter && player.currentTrack && (
        <div className="ambient-center-card">
          <img
            className="ambient-cover-art"
            src={player.currentTrack.coverLarge || player.currentTrack.coverSmall}
            alt={player.currentTrack.title}
            onClick={() => setLyricsOpen(true)}
            onMouseMove={tiltCover}
            onMouseLeave={resetTilt}
            title={t('Cliquer pour afficher les paroles')}
          />
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, textShadow: '0 4px 20px rgba(0,0,0,0.45)' }}>
              {player.currentTrack.title}
            </div>
            <div style={{ fontSize: 14.5, color: 'var(--text-secondary)', marginTop: 4 }}>
              {player.currentTrack.artist} • {player.currentTrack.album}
            </div>
          </div>
        </div>
      )}

      <LyricsOverlay
        visible={showLyrics}
        lyrics={lyrics}
        positionSec={player.position}
        durationSec={player.duration || player.currentTrack?.duration || 1}
        trackTitle={player.currentTrack?.title}
        karaoke={karaoke}
      />

      {karaoke && (
        <div className="karaoke-bar liquid-glass-popover">
          <span>{t('Karaoké')}</span>
          <button className="pill-btn" onClick={() => setKaraoke(false)}>
            {t('Quitter')}
          </button>
        </div>
      )}

      {statsOpen && <StatsPanel onClose={() => setStatsOpen(false)} />}

      {resumeOffer && !player.currentTrack && (
        <div className="resume-card liquid-glass-popover">
          {resumeOffer.track.coverSmall && <img src={resumeOffer.track.coverSmall} alt="" />}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800 }}>{t("Reprendre là où tu t'étais arrêté ?")}</div>
            <div style={{ color: 'var(--text-secondary)' }}>
              {resumeOffer.track.title} · {resumeOffer.track.artist}
            </div>
          </div>
          <button className="pill-btn on" onClick={resumePlayback}>
            {t('Reprendre')}
          </button>
          <button className="pill-btn" onClick={() => setResumeOffer(null)}>
            {t('Non')}
          </button>
        </div>
      )}

      {loggedIn && (
        <LibraryDrawer
          open={showLibrary}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          onClose={closeLibrary}
          favorites={favorites}
          playlists={playlists}
          albums={albums}
          mixes={mixes}
          queue={player.queue}
          currentTrackId={player.currentTrack?.id}
          selectedPlaylist={selectedPlaylist}
          selectedPlaylistTracks={selectedPlaylistTracks}
          selectedAlbum={selectedAlbum}
          selectedAlbumTracks={selectedAlbumTracks}
          searchResults={searchResults}
          onSelectPlaylist={setSelectedPlaylist}
          onSelectAlbum={setSelectedAlbum}
          onAfterPlayAction={handleAfterPlayAction}
        />
      )}

      {loggedIn && (
        <BottomGlassDock
          visible={showDock}
          player={player}
          libraryOpen={libraryOpen}
          lyricsOpen={lyricsOpen}
          karaoke={karaoke}
          visual={visual}
          statsRef={statsRef}
          sleep={sleep}
          onSetSleep={changeSleep}
          onToggleKaraoke={toggleKaraoke}
          onOpenStats={() => setStatsOpen((o) => !o)}
          onToggleLibrary={() => {
            setIsZenMode(false);
            setAutoHidden(false);
            setLibraryOpen((o) => !o);
          }}
          onToggleLyrics={() => setLyricsOpen((o) => !o)}
          onUpdateVisual={updateVisual}
          onEnterZen={() => {
            setLibraryOpen(false);
            setZenPeekDock(false);
            setIsZenMode(true);
            showToast(t('Mode caché actif — approche la souris en bas ou appuie sur Z / Échap'));
          }}
        />
      )}

      {toast && <div className="toast-pill liquid-glass-popover">{toast}</div>}
    </div>
  );
}

export default App;
