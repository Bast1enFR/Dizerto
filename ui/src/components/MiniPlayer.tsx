import React from 'react';
import { Heart, Maximize2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import { t } from '../i18n';
import type { PlayerState } from '../types/deezer';

interface MiniPlayerProps {
  player: PlayerState;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ player }) => {
  const track = player.currentTrack;
  const duration = Math.max(1, player.duration || track?.duration || 1);
  const pct = Math.min(100, Math.max(0, (player.position / duration) * 100));

  return (
    <div
      className="mini-player"
      onMouseDown={(e) => {
        if (e.button === 0 && e.target === e.currentTarget) hostBridge.send('window:drag');
      }}
    >
      {track ? (
        <img className="mini-cover" src={track.coverSmall || track.coverLarge} alt="" />
      ) : (
        <div className="mini-cover" />
      )}
      <div className="mini-body">
        <div className="mini-meta" onMouseDown={(e) => e.button === 0 && hostBridge.send('window:drag')}>
          <div className="mini-title">{track?.title ?? t('Aucun morceau')}</div>
          <div className="mini-artist">{track?.artist ?? ''}</div>
        </div>
        <div className="mini-controls">
          <button className="icon-btn" onClick={() => hostBridge.send('player:prev')} title={t('Précédent')}>
            <SkipBack size={16} fill="currentColor" />
          </button>
          <button className="play-orb mini-play" onClick={() => hostBridge.send('player:toggle')} title={t('Lecture / Pause')}>
            {player.isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />}
          </button>
          <button className="icon-btn" onClick={() => hostBridge.send('player:next')} title={t('Suivant')}>
            <SkipForward size={16} fill="currentColor" />
          </button>
          {track && (
            <button
              className="icon-btn"
              onClick={() => hostBridge.send('deezer:toggleLike', { trackId: track.id })}
              title={t(track.liked ? 'Retirer des coups de cœur' : 'Ajouter aux coups de cœur')}
              style={track.liked ? { color: '#ff4d79' } : undefined}
            >
              <Heart size={15} fill={track.liked ? '#ff4d79' : 'none'} />
            </button>
          )}
          <button className="icon-btn" onClick={() => hostBridge.send('window:mini', { on: false })} title={t('Agrandir')}>
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
      <div className="mini-progress" style={{ width: `${pct}%` }} />
    </div>
  );
};
