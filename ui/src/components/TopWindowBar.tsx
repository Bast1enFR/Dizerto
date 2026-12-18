import React from 'react';
import {
  Globe,
  Maximize2,
  Minimize2,
  Minus,
  Pin,
  PinOff,
  Square,
  X,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import { t } from '../i18n';
import type { DeezerUser } from '../types/deezer';

interface TopWindowBarProps {
  visible: boolean;
  user: DeezerUser | null;
  loggedIn: boolean;
  isMaximized: boolean;
  isFullscreen: boolean;
  isPinned: boolean;
  onToggleFullscreen: () => void;
  onTogglePin: () => void;
  onOpenDeezerWeb: () => void;
}

export const TopWindowBar: React.FC<TopWindowBarProps> = ({
  visible,
  user,
  loggedIn,
  isMaximized,
  isFullscreen,
  isPinned,
  onToggleFullscreen,
  onTogglePin,
  onOpenDeezerWeb,
}) => {
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 0 && e.detail === 1) {
      hostBridge.send('window:drag');
    } else if (e.button === 0 && e.detail === 2) {
      hostBridge.send('window:maximize');
    }
  };

  return (
    <header className={`top-window-bar liquid-glass ${visible ? '' : 'hidden-ui'}`}>
      <div className="top-drag-region" onMouseDown={handleMouseDown}>
        <div className="brand-pill">
          <span className="brand-dot" />
          <span>Dizertoo</span>
        </div>

        {loggedIn && user && (
          <div className="user-chip">
            <span>{user.name}</span>
            {user.isHiFi && <span className="hifi-badge">HiFi</span>}
          </div>
        )}
      </div>

      <div className="top-actions">
        <button
          className="pill-btn"
          onClick={onOpenDeezerWeb}
          title={t('Afficher la vue Web Deezer officielle')}
        >
          <Globe size={13} />
          <span>Deezer Web</span>
        </button>

        <button
          className={`icon-btn ${isPinned ? 'active' : ''}`}
          onClick={onTogglePin}
          title={t(isPinned ? 'Désépingler du premier plan' : 'Toujours au premier plan')}
        >
          {isPinned ? <Pin size={15} /> : <PinOff size={15} />}
        </button>

        <button
          className={`icon-btn ${isFullscreen ? 'active' : ''}`}
          onClick={onToggleFullscreen}
          title={t('Plein écran (F11)')}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>

        <button
          className="icon-btn"
          onClick={() => hostBridge.send('window:minimize')}
          title={t('Réduire')}
        >
          <Minus size={15} />
        </button>

        <button
          className="icon-btn"
          onClick={() => hostBridge.send('window:maximize')}
          title={t(isMaximized ? 'Restaurer' : 'Agrandir')}
        >
          <Square size={13} />
        </button>

        <button
          className="icon-btn close-btn"
          onClick={() => hostBridge.send('window:close')}
          title={t('Fermer')}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  );
};
