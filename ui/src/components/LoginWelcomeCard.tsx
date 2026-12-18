import React from 'react';
import { LogIn, Sparkles } from 'lucide-react';
import { t } from '../i18n';

interface LoginWelcomeCardProps {
  onConnectClick: () => void;
}

export const LoginWelcomeCard: React.FC<LoginWelcomeCardProps> = ({ onConnectClick }) => {
  return (
    <div className="login-card liquid-glass">
      <div
        style={{
          width: 60,
          height: 60,
          borderRadius: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, rgba(255,77,121,0.45), rgba(124,58,237,0.45))',
          border: '1px solid rgba(255,255,255,0.32)',
          boxShadow: '0 12px 30px rgba(255,77,121,0.25)',
        }}
      >
        <Sparkles size={28} />
      </div>

      <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>
        {t('Bienvenue sur Dizertoo')}
      </h1>

      <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
        {t('Connecte ton compte Deezer officiel pour profiter de toute ta bibliothèque, du Flow et de la qualité HiFi dans une interface Liquid Glass avec fond animé audio-réactif.')}
      </p>

      <button className="primary-glass-btn" onClick={onConnectClick} style={{ marginTop: 6 }}>
        <LogIn size={16} />
        <span>{t('Se connecter à Deezer')}</span>
      </button>

      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
        {t('Connexion officielle sécurisée via WebView2 • Session mémorisée localement')}
      </div>
    </div>
  );
};
