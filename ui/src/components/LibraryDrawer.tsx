import React, { memo, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Play,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import { t } from '../i18n';
import type {
  AlbumSummary,
  LibraryTab,
  PlaylistSummary,
  SmartMixItem,
  Track,
} from '../types/deezer';

interface LibraryDrawerProps {
  open: boolean;
  activeTab: LibraryTab;
  onChangeTab: (tab: LibraryTab) => void;
  onClose: () => void;
  favorites: Track[];
  playlists: PlaylistSummary[];
  albums: AlbumSummary[];
  mixes: SmartMixItem[];
  queue: Track[];
  currentTrackId?: string;
  selectedPlaylist: PlaylistSummary | null;
  selectedPlaylistTracks: Track[];
  selectedAlbum: AlbumSummary | null;
  selectedAlbumTracks: Track[];
  searchResults: { tracks: Track[]; albums: AlbumSummary[]; playlists: PlaylistSummary[] };
  onSelectPlaylist: (pl: PlaylistSummary | null) => void;
  onSelectAlbum: (al: AlbumSummary | null) => void;
  onAfterPlayAction: () => void;
}

type SortMode = 'default' | 'recent' | 'oldest';

// Tri par date d'ajout ; garde l'ordre d'origine à date égale
function sortTracks(tracks: Track[], mode: SortMode): Track[] {
  if (mode === 'default') return tracks;
  const dir = mode === 'recent' ? -1 : 1;
  return [...tracks].sort((a, b) => dir * ((a.addedAt ?? 0) - (b.addedAt ?? 0)));
}

function fmtDur(sec: number): string {
  if (!sec || sec < 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const LibraryDrawer = memo(function LibraryDrawer({
  open,
  activeTab,
  onChangeTab,
  onClose,
  favorites,
  playlists,
  albums,
  mixes,
  queue,
  currentTrackId,
  selectedPlaylist,
  selectedPlaylistTracks,
  selectedAlbum,
  selectedAlbumTracks,
  searchResults,
  onSelectPlaylist,
  onSelectAlbum,
  onAfterPlayAction,
}: LibraryDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [localFilter, setLocalFilter] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [sortOpen, setSortOpen] = useState(false);

  const SORT_LABELS: Record<SortMode, string> = {
    default: t('Ordre de la playlist'),
    recent: t('Ajouts récents'),
    oldest: t('Ajouts anciens'),
  };

  const sortSelect = (
    <div className="sort-menu" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setSortOpen(false)}>
      <button
        className={`pill-btn ${sortMode !== 'default' ? 'on' : ''}`}
        style={{ height: 40, padding: '0 14px' }}
        onClick={() => setSortOpen(!sortOpen)}
        title={t('Trier')}
      >
        <span>{SORT_LABELS[sortMode]}</span>
        <ChevronDown size={14} />
      </button>
      {sortOpen && (
        <div className="sort-menu-list liquid-glass-popover">
          {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
            <button
              key={m}
              className={`nav-item ${sortMode === m ? 'active' : ''}`}
              onClick={() => {
                setSortMode(m);
                setSortOpen(false);
              }}
            >
              {SORT_LABELS[m]}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const handlePlayTracks = (tracks: Track[], index: number) => {
    if (tracks.length === 0) return;
    hostBridge.send('deezer:playTracks', {
      trackIds: tracks.map((t) => t.id),
      startIndex: index,
    });
    onAfterPlayAction();
  };

  const handlePlayPlaylist = (playlistId: string, shuffle = false) => {
    hostBridge.send('deezer:playPlaylist', { playlistId, shuffle });
    onAfterPlayAction();
  };

  const handlePlayAlbum = (albumId: string, shuffle = false) => {
    hostBridge.send('deezer:playAlbum', { albumId, shuffle });
    onAfterPlayAction();
  };

  const handlePlayFlow = (mix?: SmartMixItem) => {
    if (!mix || mix.type === 'flow') {
      hostBridge.send('deezer:playFlow');
    } else {
      hostBridge.send('deezer:playMix', { mixId: mix.id, mixType: mix.type });
    }
    onAfterPlayAction();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    hostBridge.send('deezer:search', { query: q });
  };

  const filteredFavorites = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    const list = !q
      ? favorites
      : favorites.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        );
    return sortTracks(list, sortMode);
  }, [favorites, localFilter, sortMode]);

  const sortedPlaylistTracks = useMemo(
    () => sortTracks(selectedPlaylistTracks, sortMode),
    [selectedPlaylistTracks, sortMode]
  );

  const renderTrackList = (tracks: Track[], emptyText: string) => {
    if (tracks.length === 0) {
      return (
        <div style={{ color: 'var(--text-secondary)', fontSize: 13.5, padding: '24px 4px' }}>
          {emptyText}
        </div>
      );
    }
    return (
      <div className="track-list">
        {tracks.map((t, idx) => {
          const isCurrent = t.id === currentTrackId;
          return (
            <button
              key={`${t.id}-${idx}`}
              className={`track-row ${isCurrent ? 'playing' : ''}`}
              onClick={() => handlePlayTracks(tracks, idx)}
            >
              <img src={t.coverSmall || t.coverLarge} alt={t.title} loading="lazy" />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {t.title}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {t.artist} • {t.album}
                </div>
              </div>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtDur(t.duration)}
              </span>
              <span
                className="icon-btn"
                onClick={(ev) => {
                  ev.stopPropagation();
                  hostBridge.send('deezer:toggleLike', { trackId: t.id });
                }}
                style={t.liked ? { color: '#ff4d79' } : undefined}
              >
                <Heart size={15} fill={t.liked ? '#ff4d79' : 'none'} />
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <aside className={`library-drawer liquid-glass ${open ? '' : 'collapsed'}`}>
      <nav className="drawer-sidebar">
        <button
          className={`nav-item ${activeTab === 'flow' ? 'active' : ''}`}
          onClick={() => {
            onSelectPlaylist(null);
            onSelectAlbum(null);
            onChangeTab('flow');
          }}
        >
          <Sparkles size={17} />
          <span>Flow & Mix</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'favorites' ? 'active' : ''}`}
          onClick={() => {
            onSelectPlaylist(null);
            onSelectAlbum(null);
            onChangeTab('favorites');
          }}
        >
          <Heart size={17} />
          <span>{t('Coups de cœur')}</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'playlists' ? 'active' : ''}`}
          onClick={() => {
            onSelectAlbum(null);
            onChangeTab('playlists');
          }}
        >
          <ListMusic size={17} />
          <span>Playlists</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'albums' ? 'active' : ''}`}
          onClick={() => {
            onSelectPlaylist(null);
            onChangeTab('albums');
          }}
        >
          <Disc3 size={17} />
          <span>Albums</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'search' ? 'active' : ''}`}
          onClick={() => onChangeTab('search')}
        >
          <Search size={17} />
          <span>{t('Recherche')}</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'queue' ? 'active' : ''}`}
          onClick={() => onChangeTab('queue')}
        >
          <Radio size={17} />
          <span>{t("File d'attente")}</span>
        </button>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            className="nav-item"
            onClick={() => hostBridge.send('deezer:refreshLibrary')}
            title={t('Synchroniser avec Deezer')}
          >
            <RefreshCw size={15} />
            <span>{t('Actualiser')}</span>
          </button>
        </div>
      </nav>

      <div className="drawer-content">
        <div className="drawer-header">
          <div className="drawer-title">
            {activeTab === 'flow' && t('Flow & Mix sur mesure')}
            {activeTab === 'favorites' && `${t('Coups de cœur')} (${favorites.length})`}
            {activeTab === 'playlists' &&
              (selectedPlaylist ? selectedPlaylist.title : `${t('Tes Playlists')} (${playlists.length})`)}
            {activeTab === 'albums' &&
              (selectedAlbum ? selectedAlbum.title : `${t('Tes Albums')} (${albums.length})`)}
            {activeTab === 'search' && t('Rechercher sur Deezer')}
            {activeTab === 'queue' && `${t("File d'attente")} (${queue.length})`}
          </div>

          <button className="icon-btn" onClick={onClose} title={t('Replier le panneau')}>
            <X size={18} />
          </button>
        </div>

        <div
          key={`${activeTab}-${selectedPlaylist?.id ?? ''}-${selectedAlbum?.id ?? ''}`}
          className="glass-scroll view-in"
          style={{ flex: 1, paddingRight: 4 }}
        >
          {activeTab === 'flow' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="flow-hero">
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>{t('Lancer mon Flow')}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {t('Une bande-son infinie mêlant tes coups de cœur et de nouvelles pépites.')}
                  </div>
                </div>
                <button className="primary-glass-btn" onClick={() => handlePlayFlow()}>
                  <Play size={16} fill="currentColor" />
                  <span>{t('Écouter le Flow')}</span>
                </button>
              </div>

              {mixes.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: 10,
                    }}
                  >
                    {t('Mix faits pour toi')}
                  </div>
                  <div className="cards-grid">
                    {mixes.map((m) => (
                      <button
                        key={m.id}
                        className="media-card"
                        onClick={() => handlePlayFlow(m)}
                      >
                        {m.cover ? (
                          <img src={m.cover} alt={m.title} loading="lazy" />
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              aspectRatio: '1',
                              borderRadius: 11,
                              marginBottom: 8,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background:
                                m.accent ||
                                'linear-gradient(135deg, rgba(255,77,121,0.45), rgba(88,101,242,0.45))',
                            }}
                          >
                            <Sparkles size={32} />
                          </div>
                        )}
                        <div className="media-card-title">{t(m.title)}</div>
                        <div className="media-card-sub">{t(m.subtitle)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'favorites' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div className="search-box" style={{ flex: 1 }}>
                  <Search size={15} color="var(--text-secondary)" />
                  <input
                    value={localFilter}
                    onChange={(e) => setLocalFilter(e.target.value)}
                    placeholder={t('Filtrer dans tes coups de cœur...')}
                  />
                </div>
                {sortSelect}
                <button
                  className="primary-glass-btn"
                  onClick={() => handlePlayTracks(filteredFavorites, 0)}
                >
                  <Play size={15} fill="currentColor" />
                  <span>{t('Tout lire')}</span>
                </button>
              </div>
              {renderTrackList(
                filteredFavorites,
                t('Aucun coup de cœur chargé pour le moment.')
              )}
            </div>
          )}

          {activeTab === 'playlists' && !selectedPlaylist && (
            <div className="cards-grid">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  className="media-card"
                  onClick={() => {
                    onSelectPlaylist(pl);
                    hostBridge.send('deezer:getPlaylistTracks', { playlistId: pl.id });
                  }}
                >
                  <img src={pl.cover} alt={pl.title} loading="lazy" />
                  <div className="media-card-title">{pl.title}</div>
                  <div className="media-card-sub">{t('{n} titres', { n: pl.nbTracks })}</div>
                </button>
              ))}
            </div>
          )}

          {activeTab === 'playlists' && selectedPlaylist && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button className="pill-btn" onClick={() => onSelectPlaylist(null)}>
                  <ArrowLeft size={14} />
                  <span>Playlists</span>
                </button>
                <button
                  className="primary-glass-btn"
                  onClick={() =>
                    sortMode === 'default'
                      ? handlePlayPlaylist(selectedPlaylist.id, false)
                      : handlePlayTracks(sortedPlaylistTracks, 0)
                  }
                >
                  <Play size={15} fill="currentColor" />
                  <span>{t('Lire la playlist')}</span>
                </button>
                <button
                  className="pill-btn"
                  style={{ height: 40, padding: '0 14px' }}
                  onClick={() => handlePlayPlaylist(selectedPlaylist.id, true)}
                >
                  <Shuffle size={14} />
                  <span>{t('Aléatoire')}</span>
                </button>
                {sortSelect}
              </div>
              {renderTrackList(sortedPlaylistTracks, t('Chargement des pistes...'))}
            </div>
          )}

          {activeTab === 'albums' && !selectedAlbum && (
            <div className="cards-grid">
              {albums.map((al) => (
                <button
                  key={al.id}
                  className="media-card"
                  onClick={() => {
                    onSelectAlbum(al);
                    hostBridge.send('deezer:getAlbumTracks', { albumId: al.id });
                  }}
                >
                  <img src={al.cover} alt={al.title} loading="lazy" />
                  <div className="media-card-title">{al.title}</div>
                  <div className="media-card-sub">{al.artist}</div>
                </button>
              ))}
            </div>
          )}

          {activeTab === 'albums' && selectedAlbum && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button className="pill-btn" onClick={() => onSelectAlbum(null)}>
                  <ArrowLeft size={14} />
                  <span>Albums</span>
                </button>
                <button
                  className="primary-glass-btn"
                  onClick={() => handlePlayAlbum(selectedAlbum.id, false)}
                >
                  <Play size={15} fill="currentColor" />
                  <span>{t("Lire l'album")}</span>
                </button>
              </div>
              {renderTrackList(selectedAlbumTracks, t('Chargement des pistes...'))}
            </div>
          )}

          {activeTab === 'search' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form className="search-box" onSubmit={handleSearchSubmit}>
                <Search size={16} color="var(--text-secondary)" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('Titre, artiste, album ou playlist (Entrée pour chercher)...')}
                  autoFocus
                />
                <button type="submit" className="pill-btn">
                  {t('Chercher')}
                </button>
              </form>

              {searchResults.tracks.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>{t('Titres')}</div>
                  {renderTrackList(searchResults.tracks, '')}
                </div>
              )}

              {searchResults.albums.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Albums</div>
                  <div className="cards-grid">
                    {searchResults.albums.slice(0, 8).map((al) => (
                      <button
                        key={al.id}
                        className="media-card"
                        onClick={() => handlePlayAlbum(al.id)}
                      >
                        <img src={al.cover} alt={al.title} loading="lazy" />
                        <div className="media-card-title">{al.title}</div>
                        <div className="media-card-sub">{al.artist}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.playlists.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Playlists</div>
                  <div className="cards-grid">
                    {searchResults.playlists.slice(0, 8).map((pl) => (
                      <button
                        key={pl.id}
                        className="media-card"
                        onClick={() => handlePlayPlaylist(pl.id)}
                      >
                        <img src={pl.cover} alt={pl.title} loading="lazy" />
                        <div className="media-card-title">{pl.title}</div>
                        <div className="media-card-sub">{t('{n} titres', { n: pl.nbTracks })}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'queue' &&
            renderTrackList(
              queue,
              t('La file d’attente est vide. Lance une playlist ou ton Flow !')
            )}
        </div>
      </div>
    </aside>
  );
});
