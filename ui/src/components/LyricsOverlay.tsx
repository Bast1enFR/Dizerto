import React, { useEffect, useMemo, useRef } from 'react';
import { hostBridge } from '../bridge/hostBridge';
import { t } from '../i18n';
import type { LyricsData } from '../types/deezer';

interface LyricsOverlayProps {
  visible: boolean;
  lyrics: LyricsData | null;
  positionSec: number;
  durationSec: number;
  trackTitle?: string;
  karaoke?: boolean;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  visible,
  lyrics,
  positionSec,
  durationSec,
  trackTitle,
  karaoke = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const activeIndex = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return -1;
    const ms = positionSec * 1000;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeMs <= ms + 220) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, positionSec]);

  useEffect(() => {
    if (!visible || activeIndex < 0) return;
    activeLineRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeIndex, visible]);

  if (!visible) return null;

  // Avancement de la ligne en cours, pour le remplissage karaoké
  let lineProgress = 0;
  if (karaoke && lyrics?.synced && activeIndex >= 0) {
    const line = lyrics.lines[activeIndex];
    const next = lyrics.lines[activeIndex + 1];
    const end = next ? next.timeMs : line.timeMs + Math.max(1500, line.durationMs);
    const span = Math.max(300, Math.min(end - line.timeMs, line.durationMs > 0 ? line.durationMs : end - line.timeMs));
    lineProgress = Math.min(1, Math.max(0, (positionSec * 1000 - line.timeMs) / span));
  }

  return (
    <div ref={containerRef} className={`lyrics-stage ${karaoke ? 'karaoke' : ''}`}>
      {!lyrics || lyrics.lines.length === 0 ? (
        <div
          style={{
            marginTop: '14vh',
            color: 'var(--text-secondary)',
            fontSize: 18,
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          {trackTitle
            ? t('Paroles indisponibles pour « {t} »', { t: trackTitle })
            : t('Lance une musique pour afficher les paroles')}
        </div>
      ) : (
        <>
        {!lyrics.synced && (
          <div className="lyrics-note">
            {t('Paroles sans minutage{s} : pas de suivi pour ce titre', { s: lyrics.source && lyrics.source !== 'none' ? ` (${lyrics.source})` : '' })}
          </div>
        )}
        {lyrics.lines.map((line, i) => {
          const isActive = lyrics.synced ? i === activeIndex : false;
          const isPast = lyrics.synced ? i < activeIndex : false;
          const cls = `lyric-line ${isActive ? 'active' : isPast ? 'past' : ''}`;
          return (
            <button
              key={`${line.timeMs}-${i}`}
              ref={isActive ? activeLineRef : undefined}
              className={cls}
              onClick={() => {
                if (lyrics.synced && line.timeMs >= 0) {
                  hostBridge.send('player:seek', {
                    position: line.timeMs / 1000,
                    duration: Math.max(1, durationSec),
                  });
                }
              }}
              style={
                !lyrics.synced
                  ? { filter: 'none', color: 'rgba(255,255,255,0.86)', fontSize: '1.35rem' }
                  : isActive && karaoke
                    ? ({ '--p': `${(lineProgress * 100).toFixed(1)}%` } as React.CSSProperties)
                    : undefined
              }
            >
              {line.text || '•••'}
            </button>
          );
        })}
        </>
      )}
    </div>
  );
};
