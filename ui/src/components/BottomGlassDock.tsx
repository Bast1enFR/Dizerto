import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  EyeOff,
  Heart,
  Library,
  MessageSquareQuote,
  Mic2,
  Moon,
  MoreHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import type {
  AutoHideSeconds,
  AutoPresetMode,
  EcoMode,
  PlayerState,
  SleepTimer,
  VisualPreset,
  VisualSettings,
} from '../types/deezer';
import type { MusicStats } from './LavaLampCanvas';
import { t } from '../i18n';
import { CALM_PRESETS } from '../visuals/shaders';

interface BottomGlassDockProps {
  visible: boolean;
  player: PlayerState;
  libraryOpen: boolean;
  lyricsOpen: boolean;
  karaoke: boolean;
  visual: VisualSettings;
  statsRef: React.MutableRefObject<MusicStats>;
  sleep: SleepTimer;
  onSetSleep: (s: SleepTimer) => void;
  onToggleLibrary: () => void;
  onToggleLyrics: () => void;
  onToggleKaraoke: () => void;
  onOpenStats: () => void;
  onUpdateVisual: (patch: Partial<VisualSettings>) => void;
  onEnterZen: () => void;
}

const PRESETS: { id: VisualPreset; title: string; sub: string }[] = [
  { id: 'lava', title: 'Lampe à lave', sub: 'Cire qui monte et descend' },
  { id: 'mesh', title: 'Dégradé', sub: 'Couleurs de la pochette' },
  { id: 'halo', title: 'Halo', sub: 'Anneau du spectre' },
  { id: 'aurora', title: 'Aurore boréale', sub: 'Rideaux de lumière' },
  { id: 'dunes', title: 'Ondulations', sub: 'Collines sur le spectre' },
  { id: 'bokeh', title: 'Bokeh', sub: 'Lumières floues' },
  { id: 'rain', title: 'Pluie', sub: 'Gouttes sur la vitre' },
  { id: 'ocean', title: 'Océan de nuit', sub: 'Lune et houle' },
  { id: 'synth', title: 'Synthwave', sub: 'Soleil et grille rétro' },
  { id: 'mist', title: 'Brume', sub: 'Discret, pour le bureau' },
  { id: 'fireworks', title: "Feu d'artifice", sub: 'Ça éclate sur les basses' },
  { id: 'inferno', title: 'Brasier', sub: 'Magma en fusion, métal' },
  { id: 'storm', title: 'Orage', sub: 'Éclairs sur les kicks, rock' },
  { id: 'laser', title: 'Laser show', sub: 'Club, électro' },
  { id: 'woofer', title: 'Caisson de basses', sub: 'Pour le bass boost' },
  { id: 'retro', title: 'Rétro 2000', sub: 'Formes au hasard, comme les vieux lecteurs' },
];

const AUTO_LABEL: Record<AutoPresetMode, string> = { off: 'Non', track: 'À chaque titre', mood: "Selon l'ambiance" };
const AUTO_NEXT: Record<AutoPresetMode, AutoPresetMode> = { off: 'track', track: 'mood', mood: 'off' };
const ECO_LABEL: Record<EcoMode, string> = { auto: 'Sur batterie', on: 'Toujours', off: 'Jamais' };
const ECO_NEXT: Record<EcoMode, EcoMode> = { auto: 'on', on: 'off', off: 'auto' };

function sleepLabel(sleep: SleepTimer, now: number): string {
  if (!sleep) return '';
  if (sleep.mode === 'track') return t('Fin du titre');
  const min = Math.max(0, Math.ceil((sleep.end - now) / 60000));
  return `${min} min`;
}

// Tempo mesuré, relu deux fois par seconde
const TempoLabel: React.FC<{ statsRef: React.MutableRefObject<MusicStats> }> = ({ statsRef }) => {
  const [bpm, setBpm] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setBpm(statsRef.current.bpm), 500);
    return () => clearInterval(id);
  }, [statsRef]);
  return <span style={{ color: 'var(--text-secondary)' }}>{bpm > 0 ? `${bpm} BPM` : '—'}</span>;
};

const Toggle: React.FC<{ on: boolean; onClick: () => void }> = ({ on, onClick }) => (
  <button className={`toggle-switch ${on ? 'on' : ''}`} onClick={onClick}>
    <div className="toggle-knob" />
  </button>
);

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const BottomGlassDock: React.FC<BottomGlassDockProps> = ({
  visible,
  player,
  libraryOpen,
  lyricsOpen,
  karaoke,
  visual,
  statsRef,
  sleep,
  onSetSleep,
  onToggleLibrary,
  onToggleLyrics,
  onToggleKaraoke,
  onOpenStats,
  onUpdateVisual,
  onEnterZen,
}) => {
  const [openPopover, setOpenPopover] = useState<'visual' | 'volume' | 'sleep' | 'more' | null>(null);
  const [visualTab, setVisualTab] = useState<'look' | 'settings'>('look');
  const [now, setNow] = useState(Date.now());
  // Icône lecture/pause changée dès le clic, sans attendre Deezer
  const [optimisticPlay, setOptimisticPlay] = useState<boolean | null>(null);
  useEffect(() => setOptimisticPlay(null), [player.isPlaying]);
  useEffect(() => {
    if (optimisticPlay === null) return;
    const id = window.setTimeout(() => setOptimisticPlay(null), 2500);
    return () => clearTimeout(id);
  }, [optimisticPlay]);
  const isPlaying = optimisticPlay ?? player.isPlaying;

  useEffect(() => {
    if (!sleep) return;
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [sleep]);
  const [isDraggingSeek, setIsDraggingSeek] = useState(false);
  const [dragTime, setDragTime] = useState(0);
  const seekBarRef = useRef<HTMLDivElement | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const duration = Math.max(1, player.duration || player.currentTrack?.duration || 1);
  const displayPos = isDraggingSeek ? dragTime : Math.min(duration, Math.max(0, player.position));
  const progressPct = Math.min(100, Math.max(0, (displayPos / duration) * 100));

  const calcTimeFromPointer = (clientX: number) => {
    const el = seekBarRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * duration;
  };

  const handleSeekPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingSeek(true);
    setDragTime(calcTimeFromPointer(e.clientX));
  };

  const handleSeekPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSeek) return;
    setDragTime(calcTimeFromPointer(e.clientX));
  };

  const handleSeekPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSeek) return;
    const finalSec = calcTimeFromPointer(e.clientX);
    setIsDraggingSeek(false);
    hostBridge.send('player:seek', { position: finalSec, duration });
  };

  const track = player.currentTrack;

  const cycleAutoHide = () => {
    const nextMap: Record<AutoHideSeconds, AutoHideSeconds> = { 0: 5, 5: 10, 10: 0 };
    onUpdateVisual({ autoHideSeconds: nextMap[visual.autoHideSeconds] });
  };

  const cycleRepeat = () => {
    const next = ((player.repeat + 1) % 3) as 0 | 1 | 2;
    hostBridge.send('player:repeat', { mode: next });
  };

  return (
    <div className={`bottom-dock-wrap ${visible ? '' : 'hidden-ui'}`}>
      <div className="bottom-dock liquid-glass">
        <div className="dock-progress-row">
          <span>{formatTime(displayPos)}</span>
          <div
            ref={seekBarRef}
            className="seek-track"
            onPointerDown={handleSeekPointerDown}
            onPointerMove={handleSeekPointerMove}
            onPointerUp={handleSeekPointerUp}
          >
            <div className="seek-rail">
              <div className="seek-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
          <span>{formatTime(duration)}</span>
        </div>

        <div className="dock-main-row">
          {/* Left: Track Info + Like */}
          <div className="dock-track-info">
            {track ? (
              <>
                <img
                  key={`c-${track.id}`}
                  className="dock-cover"
                  src={track.coverSmall || track.coverLarge}
                  alt={track.title}
                  onClick={onToggleLyrics}
                  title={t('Afficher / masquer les paroles')}
                />
                <div className="dock-meta" key={`m-${track.id}`}>
                  <div className="dock-title" title={track.title}>
                    {track.title}
                  </div>
                  <div className="dock-artist" title={`${track.artist} — ${track.album}`}>
                    {track.artist}
                    {player.audioQuality ? ` • ${player.audioQuality}` : ''}
                  </div>
                </div>
                <button
                  className={`icon-btn ${track.liked ? 'active' : ''}`}
                  onClick={() => hostBridge.send('deezer:toggleLike', { trackId: track.id })}
                  title={t(track.liked ? 'Retirer des coups de cœur' : 'Ajouter aux coups de cœur')}
                  style={track.liked ? { color: '#ff4d79' } : undefined}
                >
                  <Heart size={16} fill={track.liked ? '#ff4d79' : 'none'} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => hostBridge.send('deezer:radioFromTrack', { trackId: track.id })}
                  title={t('Lancer une radio à partir de ce titre')}
                >
                  <Radio size={16} />
                </button>
              </>
            ) : (
              <div className="dock-meta">
                <div className="dock-title">{t('Aucune piste en lecture')}</div>
                <div className="dock-artist">{t('Ouvre la bibliothèque pour lancer ton Flow')}</div>
              </div>
            )}
          </div>

          {/* Center: Transport */}
          <div className="dock-controls">
            <button
              className={`icon-btn ${player.shuffle ? 'active' : ''}`}
              onClick={() => hostBridge.send('player:shuffle', { enabled: !player.shuffle })}
              title={t('Lecture aléatoire')}
            >
              <Shuffle size={16} />
            </button>

            <button
              className="icon-btn"
              onClick={() => hostBridge.send('player:prev')}
              title={t('Piste précédente')}
            >
              <SkipBack size={18} fill="currentColor" />
            </button>

            <button
              className="play-orb"
              onClick={() => {
                setOptimisticPlay(!isPlaying);
                hostBridge.send('player:toggle');
              }}
              title={t(isPlaying ? 'Pause (Espace)' : 'Lecture (Espace)')}
            >
              {isPlaying ? (
                <Pause size={19} fill="currentColor" />
              ) : (
                <Play size={19} fill="currentColor" style={{ marginLeft: 2 }} />
              )}
            </button>

            <button
              className="icon-btn"
              onClick={() => hostBridge.send('player:next')}
              title={t('Piste suivante')}
            >
              <SkipForward size={18} fill="currentColor" />
            </button>

            <button
              className={`icon-btn ${player.repeat > 0 ? 'active' : ''}`}
              onClick={cycleRepeat}
              title={t('Répétition')}
            >
              {player.repeat === 2 ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>

          {/* Right: Drawer, Lyrics, Visual, Volume, Zen */}
          <div className="dock-tools" ref={toolsRef}>
            <button
              className={`icon-btn ${libraryOpen ? 'active' : ''}`}
              onClick={onToggleLibrary}
              title={t('Bibliothèque Deezer (B)')}
            >
              <Library size={17} />
            </button>

            <button
              className={`icon-btn ${lyricsOpen ? 'active' : ''}`}
              onClick={onToggleLyrics}
              title={t('Paroles synchronisées (L)')}
            >
              <MessageSquareQuote size={17} />
            </button>

            <button
              className={`icon-btn ${openPopover === 'visual' ? 'active' : ''}`}
              onClick={() => setOpenPopover(openPopover === 'visual' ? null : 'visual')}
              title={t('Ambiance et réglages')}
            >
              <Sparkles size={17} />
            </button>

            <button
              className={`icon-btn ${openPopover === 'volume' ? 'active' : ''}`}
              onClick={() => setOpenPopover(openPopover === 'volume' ? null : 'volume')}
              title={t('Volume : {v} %', { v: Math.round(player.volume * 100) })}
            >
              {player.volume <= 0.01 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>

            <button
              className={`icon-btn ${openPopover === 'more' || openPopover === 'sleep' || karaoke || sleep ? 'active' : ''}`}
              onClick={() => setOpenPopover(openPopover === 'more' ? null : 'more')}
              title={t('Plus')}
            >
              <MoreHorizontal size={17} />
            </button>

            {openPopover === 'more' && (
              <div className="dock-popover liquid-glass-popover" style={{ width: 240, gap: 2, padding: 8 }}>
                <button className={`nav-item ${karaoke ? 'active' : ''}`} onClick={onToggleKaraoke}>
                  <Mic2 size={16} />
                  <span>{t('Mode karaoké (K)')}</span>
                </button>
                <button className={`nav-item ${sleep ? 'active' : ''}`} onClick={() => setOpenPopover('sleep')}>
                  <Moon size={16} />
                  <span>{sleep ? t('Arrêt : {s}', { s: sleepLabel(sleep, now) }) : t('Minuteur de sommeil')}</span>
                </button>
                <button className="nav-item" onClick={() => { setOpenPopover(null); onOpenStats(); }}>
                  <BarChart3 size={16} />
                  <span>{t('Mes écoutes')}</span>
                </button>
                <button className="nav-item" onClick={() => { setOpenPopover(null); hostBridge.send('window:mini', { on: true }); }}>
                  <PictureInPicture2 size={16} />
                  <span>{t('Mini-lecteur')}</span>
                </button>
                <button className="nav-item" onClick={() => { setOpenPopover(null); onEnterZen(); }}>
                  <EyeOff size={16} />
                  <span>{t('Tout cacher (Z)')}</span>
                </button>
              </div>
            )}

            {openPopover === 'volume' && (
              <div className="dock-popover liquid-glass-popover" style={{ width: 220 }}>
                <div className="popover-row">
                  <span style={{ fontWeight: 700 }}>{t('Volume')}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {Math.round(player.volume * 100)} %
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={player.volume}
                  className="range-glass"
                  onChange={(e) =>
                    hostBridge.send('player:volume', { volume: Number(e.target.value) })
                  }
                />
              </div>
            )}

            {openPopover === 'sleep' && (
              <div className="dock-popover liquid-glass-popover" style={{ width: 250 }}>
                <div className="popover-row">
                  <span style={{ fontWeight: 700 }}>{t('Arrêter la musique')}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{sleepLabel(sleep, now)}</span>
                </div>
                <div className="preset-grid">
                  {[15, 30, 45, 60, 90].map((m) => (
                    <button
                      key={m}
                      className="pill-btn"
                      onClick={() => {
                        onSetSleep({ mode: 'time', end: Date.now() + m * 60000 });
                        setNow(Date.now());
                      }}
                    >
                      {t('Dans {m} min', { m })}
                    </button>
                  ))}
                  <button
                    className="pill-btn"
                    disabled={!track}
                    onClick={() => track && onSetSleep({ mode: 'track', trackId: track.id })}
                  >
                    {t('Fin du titre')}
                  </button>
                </div>
                {sleep && (
                  <button className="pill-btn" onClick={() => onSetSleep(null)}>
                    {t('Annuler le minuteur')}
                  </button>
                )}
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {t('Le volume baisse doucement pendant les 20 dernières secondes.')}
                </div>
              </div>
            )}

            {openPopover === 'visual' && (
              <div className="dock-popover liquid-glass-popover">
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className={`pill-btn ${visualTab === 'look' ? 'on' : ''}`} onClick={() => setVisualTab('look')}>
                    {t('Ambiance')}
                  </button>
                  <button className={`pill-btn ${visualTab === 'settings' ? 'on' : ''}`} onClick={() => setVisualTab('settings')}>
                    {t('Réglages')}
                  </button>
                  <span style={{ marginLeft: 'auto', fontSize: 12, alignSelf: 'center' }}>
                    <TempoLabel statsRef={statsRef} />
                  </span>
                </div>

                {visualTab === 'look' && (<>
                {[
                  { label: t('Calmes'), list: PRESETS.filter((x) => CALM_PRESETS.includes(x.id)) },
                  { label: t('Énergiques'), list: PRESETS.filter((x) => !CALM_PRESETS.includes(x.id)) },
                ].map((g) => (
                  <React.Fragment key={g.label}>
                    <div className="popover-section">{g.label}</div>
                <div className="preset-grid">
                  {g.list.map((p) => (
                    <button
                      key={p.id}
                      className={`preset-card ${visual.preset === p.id ? 'selected' : ''}`}
                      onClick={() => onUpdateVisual({ preset: p.id })}
                    >
                      <div className="preset-title">{t(p.title)}</div>
                      <div className="preset-sub">{t(p.sub)}</div>
                    </button>
                  ))}
                </div>
                  </React.Fragment>
                ))}

                <div className="popover-row">
                  <span>{t('Réactivité audio')}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {Math.round(visual.intensity * 100)} %
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={visual.intensity}
                  className="range-glass"
                  onChange={(e) => onUpdateVisual({ intensity: Number(e.target.value) })}
                />

                <div className="popover-row">
                  <span>{t('Luminosité du fond')}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {Math.round(visual.brightness * 100)} %
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  value={visual.brightness}
                  className="range-glass"
                  onChange={(e) => onUpdateVisual({ brightness: Number(e.target.value) })}
                />

                <div className="popover-row">
                  <span>{t('Changer de fond tout seul')}</span>
                  <button className="pill-btn" onClick={() => onUpdateVisual({ autoPreset: AUTO_NEXT[visual.autoPreset] })}>
                    {t(AUTO_LABEL[visual.autoPreset])}
                  </button>
                </div>

                </>)}

                {visualTab === 'settings' && (<>
                <div className="popover-row">
                  <span>{t('Économie (30 i/s)')}</span>
                  <button className="pill-btn" onClick={() => onUpdateVisual({ eco: ECO_NEXT[visual.eco] })}>
                    {t(ECO_LABEL[visual.eco])}
                  </button>
                </div>

                <div className="popover-row">
                  <span>{t('Bass boost')}</span>
                  <Toggle on={visual.bassBoost} onClick={() => onUpdateVisual({ bassBoost: !visual.bassBoost })} />
                </div>

                <div className="popover-row">
                  <span>{t('Langue')}</span>
                  <button className="pill-btn" onClick={() => onUpdateVisual({ language: visual.language === 'fr' ? 'en' : 'fr' })}>
                    {visual.language === 'fr' ? 'Français' : 'English'}
                  </button>
                </div>
                <div className="popover-row">
                  <span>{t('Paroles en mode caché')}</span>
                  <Toggle on={visual.showLyricsInZen} onClick={() => onUpdateVisual({ showLyricsInZen: !visual.showLyricsInZen })} />
                </div>

                <div className="popover-row">
                  <span>{t('Replier après choix')}</span>
                  <Toggle on={visual.collapseOnPlay} onClick={() => onUpdateVisual({ collapseOnPlay: !visual.collapseOnPlay })} />
                </div>

                <div className="popover-row">
                  <span>{t('Mode PC peu puissant')}</span>
                  <Toggle on={visual.lowSpec} onClick={() => onUpdateVisual({ lowSpec: !visual.lowSpec })} />
                </div>

                <div className="popover-row">
                  <span>{t('Fermer = continuer en fond')}</span>
                  <Toggle on={visual.closeToTray} onClick={() => onUpdateVisual({ closeToTray: !visual.closeToTray })} />
                </div>

                <div className="popover-row">
                  <span>{t('Auto-hide (inactivité)')}</span>
                  <button className="pill-btn" onClick={cycleAutoHide}>
                    {visual.autoHideSeconds === 0 ? t('Désactivé') : `${visual.autoHideSeconds} s`}
                  </button>
                </div>
                </>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
