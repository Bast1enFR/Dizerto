import React, { useMemo } from 'react';
import { Play, X } from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import { t } from '../i18n';
import { computeStats, loadHistory } from '../utils/history';

interface StatsPanelProps {
  onClose: () => void;
}

function formatMin(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

export const StatsPanel: React.FC<StatsPanelProps> = ({ onClose }) => {
  const stats = useMemo(() => computeStats(loadHistory(), Date.now()), []);
  const play = (id: string) => hostBridge.send('deezer:playTracks', { trackIds: [id], startIndex: 0 });

  return (
    <div className="stats-panel liquid-glass-popover">
      <div className="stats-head">
        <div style={{ fontSize: 17, fontWeight: 800 }}>{t('Mes écoutes')}</div>
        <button className="icon-btn" onClick={onClose} title={t('Fermer')}>
          <X size={16} />
        </button>
      </div>

      <div className="stats-tiles">
        <div className="stats-tile"><span>{t("Aujourd'hui")}</span><b>{formatMin(stats.todayMin)}</b></div>
        <div className="stats-tile"><span>{t('7 jours')}</span><b>{formatMin(stats.weekMin)}</b></div>
        <div className="stats-tile"><span>{t('Ce mois-ci')}</span><b>{formatMin(stats.monthMin)}</b></div>
      </div>

      {stats.recent.length === 0 ? (
        <div className="stats-empty">{t("Rien encore. Un morceau compte dès 30 secondes d'écoute.")}</div>
      ) : (
        <div className="stats-cols">
          <div>
            <div className="stats-sub">{t('Artistes du mois')}</div>
            {stats.topArtists.map((a, i) => (
              <div key={a.name} className="stats-row">
                <span className="stats-rank">{i + 1}</span>
                <span className="stats-name">{a.name}</span>
                <span className="stats-val">{formatMin(a.min)}</span>
              </div>
            ))}
            <div className="stats-sub" style={{ marginTop: 14 }}>{t('Titres du mois')}</div>
            {stats.topTracks.map((t, i) => (
              <button key={t.entry.id} className="stats-row stats-btn" onClick={() => play(t.entry.id)}>
                <span className="stats-rank">{i + 1}</span>
                <span className="stats-name">{t.entry.title} · {t.entry.artist}</span>
                <span className="stats-val">{t.count}×</span>
              </button>
            ))}
          </div>
          <div>
            <div className="stats-sub">{t('Écoutés récemment')}</div>
            <div className="stats-recent">
              {stats.recent.map((e) => (
                <button key={`${e.id}-${e.ts}`} className="stats-row stats-btn" onClick={() => play(e.id)}>
                  {e.cover ? <img src={e.cover} alt="" /> : <span className="stats-rank" />}
                  <span className="stats-name">{e.title} · {e.artist}</span>
                  <Play size={13} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
