namespace Deezerto.App;

public static class DeezerBridgeScript
{
    public const string Script = """
(() => {
  if (window !== window.top) return;
  if (!location.hostname.endsWith('deezer.com')) return;
  if (window.__deezertoBridgeInstalled) return;
  window.__deezertoBridgeInstalled = true;

  const postToHost = (payload) => {
    try {
      window.chrome?.webview?.postMessage(JSON.stringify(payload));
    } catch (_) {}
  };

  // Bass boost : branché sur les lecteurs de la page seulement à la première activation,
  // pour ne rien toucher tant qu'il est éteint
  const mediaEls = new Set();
  const fx = { bass: false, ctx: null, chains: new Map() };
  const BASS_DB = 8;

  function attachFx(el) {
    if (fx.chains.has(el)) return;
    try {
      const ctx = fx.ctx = fx.ctx || new AudioContext();
      const src = ctx.createMediaElementSource(el);
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 120;
      // Limiteur pour éviter la saturation quand les basses montent
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.2;
      src.connect(low).connect(comp).connect(ctx.destination);

      const chain = { low, comp };
      fx.chains.set(el, chain);
      applyFx(chain, true);
    } catch (_) {}
  }

  function applyFx(c, instant) {
    const now = fx.ctx.currentTime;
    const tc = instant ? 0.001 : 0.12;
    c.low.gain.setTargetAtTime(fx.bass ? BASS_DB : 0, now, tc);
    c.comp.ratio.setTargetAtTime(fx.bass ? 6 : 1, now, tc);
  }

  function setFx(patch) {
    Object.assign(fx, patch);
    if (fx.bass) mediaEls.forEach(attachFx);
    if (!fx.ctx) return;
    if (fx.ctx.state === 'suspended') fx.ctx.resume().catch(() => {});
    fx.chains.forEach((c) => applyFx(c, false));
  }

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    mediaEls.add(this);
    if (fx.bass || fx.chains.size > 0) {
      attachFx(this);
      if (fx.ctx && fx.ctx.state === 'suspended') fx.ctx.resume().catch(() => {});
    }
    return origPlay.apply(this, args);
  };

  let apiToken = '';
  let userId = '';
  let lovedPlaylistId = '';
  let isLoggedIn = false;
  let likedSet = new Set();
  const rawSongsCache = new Map();

  const coverUrl = (md5, size = 500, type = 'cover') => {
    if (!md5) return '';
    return `https://e-cdns-images.dzcdn.net/images/${type}/${md5}/${size}x${size}-000000-80-0-0.jpg`;
  };

  const mapRawSong = (s) => {
    if (!s || !s.SNG_ID) return null;
    const id = String(s.SNG_ID);
    if (s.TRACK_TOKEN) {
      rawSongsCache.set(id, s);
    }
    const md5 = s.ALB_PICTURE || s.MD5_ORIGIN || '';
    return {
      id,
      title: s.SNG_TITLE || 'Titre inconnu',
      artist: s.ART_NAME || (Array.isArray(s.ARTISTS) && s.ARTISTS[0]?.ART_NAME) || 'Artiste inconnu',
      artistId: s.ART_ID ? String(s.ART_ID) : undefined,
      album: s.ALB_TITLE || '',
      albumId: s.ALB_ID ? String(s.ALB_ID) : undefined,
      duration: Number(s.DURATION || 0),
      coverSmall: coverUrl(md5, 250),
      coverLarge: coverUrl(md5, 1000),
      liked: likedSet.has(id),
      quality: s.FILESIZE_FLAC && Number(s.FILESIZE_FLAC) > 0 ? 'FLAC' : 'HQ',
      addedAt: Number(s.DATE_ADD || 0),
    };
  };

  async function gwCall(method, body = {}, retried = false) {
    const tokenParam = method === 'deezer.getUserData' ? '' : apiToken;
    const url = `https://www.deezer.com/ajax/gw-light.php?method=${encodeURIComponent(method)}&input=3&api_version=1.0&api_token=${encodeURIComponent(tokenParam)}`;
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    const err = json?.error;
    const errStr = err ? JSON.stringify(err) : '';
    if (!retried && method !== 'deezer.getUserData' &&
        (errStr.includes('VALID_TOKEN_REQUIRED') || errStr.includes('CSRF'))) {
      await refreshUserData();
      return gwCall(method, body, true);
    }
    return json;
  }

  async function refreshUserData() {
    const data = await gwCall('deezer.getUserData', {});
    const res = data?.results;
    if (!res) return null;
    apiToken = res.checkForm || '';
    const u = res.USER || {};
    const uid = Number(u.USER_ID || 0);
    if (uid > 0) {
      userId = String(uid);
      lovedPlaylistId = String(u.LOVEDTRACKS_ID || '');
      const offer = String(res.OFFER_NAME || '').toLowerCase();
      const isHiFi = Boolean(u.OPTIONS?.web_sound_quality?.lossless || offer.includes('hifi'));
      isLoggedIn = true;
      postToHost({
        type: 'auth:status',
        loggedIn: true,
        user: {
          id: userId,
          name: u.BLOG_NAME || u.USER_NAME || 'Compte Deezer',
          avatarUrl: u.USER_PICTURE ? coverUrl(u.USER_PICTURE, 250, 'user') : undefined,
          isHiFi,
          lovedPlaylistId,
        },
      });
      return res;
    } else {
      isLoggedIn = false;
      postToHost({ type: 'auth:status', loggedIn: false });
      return null;
    }
  }

  let favNb = 250;
  async function fetchFavorites(nb = favNb) {
    if (!lovedPlaylistId) return;
    favNb = nb;
    const resp = await gwCall('playlist.getSongs', {
      playlist_id: lovedPlaylistId,
      nb,
      start: 0,
    });
    const raw = resp?.results?.data || [];
    likedSet = new Set(raw.map((s) => String(s.SNG_ID)));
    const tracks = raw.map(mapRawSong).filter(Boolean);
    postToHost({ type: 'library:favorites', tracks });
    emitMixes(raw);
  }

  async function fetchPlaylists() {
    if (!userId) return;
    const resp = await gwCall('deezer.pageProfile', {
      user_id: userId,
      tab: 'playlists',
      nb: 80,
    });
    const list = resp?.results?.TAB?.playlists?.data || [];
    const playlists = list.map((p) => ({
      id: String(p.PLAYLIST_ID),
      title: p.TITLE || 'Playlist',
      nbTracks: Number(p.NB_SONG || 0),
      cover: coverUrl(p.PLAYLIST_PICTURE || '', 500, p.PICTURE_TYPE || 'playlist'),
      creator: p.PARENT_USERNAME || '',
      isLoved: String(p.PLAYLIST_ID) === lovedPlaylistId,
    }));
    postToHost({ type: 'library:playlists', playlists });
  }

  async function fetchAlbums() {
    if (!userId) return;
    const resp = await gwCall('deezer.pageProfile', {
      user_id: userId,
      tab: 'albums',
      nb: 80,
    });
    const list = resp?.results?.TAB?.albums?.data || [];
    const albums = list.map((a) => ({
      id: String(a.ALB_ID),
      title: a.ALB_TITLE || 'Album',
      artist: a.ART_NAME || '',
      nbTracks: Number(a.NUMBER_TRACK || 0),
      cover: coverUrl(a.ALB_PICTURE || '', 500, 'cover'),
    }));
    postToHost({ type: 'library:albums', albums });
  }

  // Humeurs du Flow Deezer (config_id de radio.getUserRadio)
  const FLOW_MOODS = [
    { id: 'chill', title: 'Flow Chill', subtitle: 'Calme, pour la lampe à lave', accent: 'linear-gradient(135deg, rgba(139,92,246,0.5), rgba(236,72,153,0.5))' },
    { id: 'motivation', title: 'Flow Motivation', subtitle: 'De l\'énergie', accent: 'linear-gradient(135deg, rgba(249,115,22,0.5), rgba(239,68,68,0.5))' },
    { id: 'party', title: 'Flow Fête', subtitle: 'Pour danser', accent: 'linear-gradient(135deg, rgba(236,72,153,0.5), rgba(234,179,8,0.5))' },
    { id: 'focus', title: 'Flow Focus', subtitle: 'Pour se concentrer', accent: 'linear-gradient(135deg, rgba(16,185,129,0.5), rgba(59,130,246,0.5))' },
    { id: 'melancholy', title: 'Flow Mélancolie', subtitle: 'Doux et triste', accent: 'linear-gradient(135deg, rgba(59,130,246,0.5), rgba(100,116,139,0.5))' },
  ];

  // Flow, humeurs, puis un mix par artiste le plus présent dans les coups de cœur
  function emitMixes(favRaw = []) {
    const byArtist = new Map();
    for (const s of favRaw) {
      const a = String(s?.ART_ID || '');
      if (!a) continue;
      const e = byArtist.get(a);
      if (e) e.n++; else byArtist.set(a, { n: 1, s });
    }
    const artistMixes = [...byArtist.values()]
      .filter((e) => e.n >= 2)
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .map(({ s }) => ({
        id: String(s.SNG_ID),
        title: `Mix ${s.ART_NAME || ''}`.trim(),
        subtitle: 'Fait à partir de tes coups de cœur',
        type: 'radio',
        cover: coverUrl(s.ALB_PICTURE || '', 500),
      }));
    postToHost({
      type: 'library:mixes',
      mixes: [
        { id: 'flow', title: 'Mon Flow', subtitle: 'Lecture infinie personnalisée', type: 'flow' },
        ...FLOW_MOODS.map((m) => ({ ...m, type: 'mix' })),
        ...artistMixes,
      ],
    });
  }

  let fullFavTimer = 0;
  async function bootstrapLibrary() {
    emitMixes();
    await Promise.all([fetchFavorites(), fetchPlaylists(), fetchAlbums()].map((pr) => pr.catch(() => {})));
    // Le reste des coups de cœur plus tard, pour ne pas freiner le début de la lecture
    clearTimeout(fullFavTimer);
    fullFavTimer = setTimeout(() => fetchFavorites(1000).catch(() => {}), 20000);
  }

  async function ensureRawSongs(trackIds) {
    const missing = trackIds.filter((id) => !rawSongsCache.has(String(id)));
    if (missing.length > 0) {
      const resp = await gwCall('song.getListData', { sng_ids: missing });
      const list = resp?.results?.data || [];
      for (const s of list) {
        if (s?.SNG_ID) rawSongsCache.set(String(s.SNG_ID), s);
      }
    }
    return trackIds.map((id) => rawSongsCache.get(String(id))).filter(Boolean);
  }

  // "[01:23.45]" en millisecondes
  function lrcToMs(ts) {
    const m = /\[?(\d+):(\d+)(?:\.(\d+))?\]?/.exec(String(ts || ''));
    if (!m) return 0;
    const frac = m[3] ? Number((m[3] + '00').slice(0, 3)) : 0;
    return (Number(m[1]) * 60 + Number(m[2])) * 1000 + frac;
  }

  function getPlayer() {
    return window.dzPlayer || null;
  }

  function tryPreferLossless(p) {
    try {
      if (p?.control?.setAudioQuality) {
        p.control.setAudioQuality('lossless');
      }
    } catch (_) {}
  }

  async function handleCommand(cmd) {
    const p = getPlayer();
    switch (cmd.type) {
      case 'player:toggle':
        if (p?.control?.togglePause) p.control.togglePause();
        else if (p?.isPlaying?.()) p?.control?.pause?.();
        else p?.control?.play?.();
        break;

      case 'player:play':
        if (p && !p.isPlaying?.()) {
          if (p.control?.play) p.control.play(); else p.control?.togglePause?.();
        }
        break;

      case 'player:pause':
        if (p?.isPlaying?.()) {
          if (p.control?.pause) p.control.pause(); else p.control?.togglePause?.();
        }
        break;

      case 'deezer:bassBoost':
        setFx({ bass: Boolean(cmd.enabled) });
        break;

      case 'deezer:radioFromTrack': {
        const sid = String(cmd.trackId || '');
        let rawList = [];
        try {
          const resp = await gwCall('song.getSearchTrackMix', { sng_id: sid, start_with_input_track: true });
          rawList = resp?.results?.data || [];
        } catch (_) {}
        if (rawList.length > 0 && p?.play) {
          rawList.forEach((s) => s?.SNG_ID && rawSongsCache.set(String(s.SNG_ID), s));
          tryPreferLossless(p);
          p.play({ type: 'radio', id: `track-${sid}`, data: rawList, index: 0 });
          postToHost({ type: 'host:toast', message: 'Radio lancée à partir de ce titre' });
        } else {
          postToHost({ type: 'host:toast', message: "Impossible de lancer la radio de ce titre" });
        }
        break;
      }

      case 'player:next':
        p?.control?.nextSong?.();
        break;

      case 'player:prev':
        p?.control?.prevSong?.();
        break;

      case 'player:seek': {
        const dur = Math.max(1, Number(cmd.duration || p?.getDuration?.() || 1));
        const pos = Math.max(0, Number(cmd.position || 0));
        const ratio = Math.max(0, Math.min(1, pos / dur));
        p?.control?.seek?.(ratio);
        break;
      }

      case 'player:volume': {
        const vol = Math.max(0, Math.min(1, Number(cmd.volume ?? 0.8)));
        p?.control?.setVolume?.(vol);
        break;
      }

      case 'player:shuffle':
        p?.control?.setShuffle?.(Boolean(cmd.enabled));
        break;

      case 'player:repeat':
        p?.control?.setRepeat?.(Number(cmd.mode || 0));
        break;

      case 'deezer:refreshLibrary':
        await refreshUserData();
        if (isLoggedIn) await bootstrapLibrary();
        break;

      case 'deezer:getPlaylistTracks': {
        const resp = await gwCall('playlist.getSongs', {
          playlist_id: String(cmd.playlistId),
          nb: 1000,
          start: 0,
        });
        const tracks = (resp?.results?.data || []).map(mapRawSong).filter(Boolean);
        postToHost({ type: 'playlist:tracks', playlistId: String(cmd.playlistId), tracks });
        break;
      }

      case 'deezer:getAlbumTracks': {
        const resp = await gwCall('song.getListByAlbum', {
          alb_id: String(cmd.albumId),
          nb: 200,
        });
        const tracks = (resp?.results?.data || []).map(mapRawSong).filter(Boolean);
        postToHost({ type: 'album:tracks', albumId: String(cmd.albumId), tracks });
        break;
      }

      case 'deezer:playTracks': {
        const ids = (cmd.trackIds || []).map(String);
        const startIndex = Number(cmd.startIndex || 0);
        const rawList = await ensureRawSongs(ids);
        if (rawList.length > 0 && p?.play) {
          tryPreferLossless(p);
          p.play({ type: 'tracks', data: rawList, index: Math.min(startIndex, rawList.length - 1) });
        }
        break;
      }

      case 'deezer:playPlaylist': {
        const pid = String(cmd.playlistId);
        const resp = await gwCall('playlist.getSongs', { playlist_id: pid, nb: 300, start: 0 });
        const rawList = resp?.results?.data || [];
        rawList.forEach((s) => s?.SNG_ID && rawSongsCache.set(String(s.SNG_ID), s));
        if (rawList.length > 0 && p?.play) {
          tryPreferLossless(p);
          if (cmd.shuffle) p?.control?.setShuffle?.(true);
          p.play({ type: 'playlist', id: pid, data: rawList, index: 0 });
        }
        break;
      }

      case 'deezer:playAlbum': {
        const aid = String(cmd.albumId);
        const resp = await gwCall('song.getListByAlbum', { alb_id: aid, nb: 200 });
        const rawList = resp?.results?.data || [];
        rawList.forEach((s) => s?.SNG_ID && rawSongsCache.set(String(s.SNG_ID), s));
        if (rawList.length > 0 && p?.play) {
          tryPreferLossless(p);
          p.play({ type: 'album', id: aid, data: rawList, index: 0 });
        }
        break;
      }

      case 'deezer:playFlow':
      case 'deezer:playMix': {
        if (cmd.mixType === 'radio') {
          await handleCommand({ type: 'deezer:radioFromTrack', trackId: cmd.mixId });
          break;
        }
        const configId = cmd.type === 'deezer:playMix' && cmd.mixId ? String(cmd.mixId) : 'default';
        let played = false;
        try {
          let resp = await gwCall('radio.getUserRadio', { user_id: userId, config_id: configId });
          if (!(resp?.results?.data || []).length && configId !== 'default') {
            resp = await gwCall('radio.getUserRadio', { user_id: userId, config_id: 'default' });
          }
          const rawList = resp?.results?.data || [];
          if (rawList.length > 0 && p?.play) {
            rawList.forEach((s) => s?.SNG_ID && rawSongsCache.set(String(s.SNG_ID), s));
            tryPreferLossless(p);
            p.play({ type: 'radio', id: `user-${userId}`, data: rawList, index: 0 });
            played = true;
          }
        } catch (_) {}
        if (!played) {
          // Reliable DOM fallback: click the Flow button on Deezer web
          const flowBtn = document.querySelector('[data-testid*="flow" i] button, button[aria-label*="Flow" i]');
          if (flowBtn) {
            flowBtn.click();
            played = true;
          }
        }
        if (!played && lovedPlaylistId) {
          // Secondary fallback: shuffle loved tracks
          await handleCommand({ type: 'deezer:playPlaylist', playlistId: lovedPlaylistId, shuffle: true });
        }
        break;
      }

      case 'deezer:toggleLike': {
        const tid = String(cmd.trackId);
        const already = likedSet.has(tid);
        if (already) {
          await gwCall('favorite_song.remove', { SNG_ID: tid });
          likedSet.delete(tid);
        } else {
          await gwCall('favorite_song.add', { SNG_ID: tid });
          likedSet.add(tid);
        }
        await fetchFavorites();
        break;
      }

      case 'deezer:search': {
        const q = String(cmd.query || '').trim();
        if (!q) break;
        const resp = await gwCall('deezer.pageSearch', {
          query: q,
          start: 0,
          nb: 25,
          suggest: true,
        });
        const res = resp?.results || {};
        const tracks = (res.TRACK?.data || []).map(mapRawSong).filter(Boolean);
        const albums = (res.ALBUM?.data || []).map((a) => ({
          id: String(a.ALB_ID),
          title: a.ALB_TITLE || '',
          artist: a.ART_NAME || '',
          cover: coverUrl(a.ALB_PICTURE || '', 500, 'cover'),
        }));
        const playlists = (res.PLAYLIST?.data || []).map((pl) => ({
          id: String(pl.PLAYLIST_ID),
          title: pl.TITLE || '',
          nbTracks: Number(pl.NB_SONG || 0),
          cover: coverUrl(pl.PLAYLIST_PICTURE || '', 500, pl.PICTURE_TYPE || 'playlist'),
        }));
        postToHost({ type: 'search:results', query: q, tracks, albums, playlists });
        break;
      }

      case 'deezer:getLyrics': {
        const tid = String(cmd.trackId || '');
        let plainText = '';
        try {
          const resp = await gwCall('song.getLyrics', { sng_id: tid });
          const r = resp?.results;
          if (r && Array.isArray(r.LYRICS_SYNC_JSON) && r.LYRICS_SYNC_JSON.length > 0) {
            const lines = r.LYRICS_SYNC_JSON
              .filter((x) => x && (x.line !== undefined))
              .map((x) => ({
                timeMs: x.milliseconds !== undefined ? Number(x.milliseconds) : lrcToMs(x.lrc_timestamp),
                durationMs: Number(x.duration || 3000),
                text: String(x.line || ''),
              }));
            postToHost({
              type: 'lyrics:data',
              lyrics: { trackId: tid, synced: true, lines, source: 'Deezer' },
            });
            return;
          }
          // Texte sans les temps : gardé en secours, LRCLIB peut avoir la version synchronisée
          if (r && typeof r.LYRICS_TEXT === 'string' && r.LYRICS_TEXT.trim()) {
            plainText = r.LYRICS_TEXT;
          }
        } catch (_) {}
        postToHost({
          type: 'lyrics:fallbackRequest',
          trackId: tid,
          title: cmd.title || '',
          artist: cmd.artist || '',
          album: cmd.album || '',
          duration: Number(cmd.duration || 0),
          plainText,
        });
        break;
      }
    }
  }

  window.__deezertoHandleCommand = (cmd) => {
    Promise.resolve(handleCommand(cmd)).catch(() => {}).finally(() => setTimeout(pushState, 30));
  };

  // Poll auth status until logged in, then bootstrap
  async function initSessionLoop() {
    try {
      const userData = await refreshUserData();
      if (userData && isLoggedIn) {
        await bootstrapLibrary();
        return;
      }
    } catch (_) {}
    setTimeout(initSessionLoop, 2200);
  }

  // Lecteur Deezer absent alors qu'on est connecté : Deezer a sans doute changé son site
  let missingSince = 0;
  let missingWarned = false;

  // État du lecteur : 4 fois par seconde, et tout de suite quand l'audio démarre ou s'arrête
  function pushState() {
    const p = getPlayer();
    if (!p) {
      if (isLoggedIn) {
        missingSince = missingSince || Date.now();
        if (!missingWarned && Date.now() - missingSince > 30000) {
          missingWarned = true;
          postToHost({ type: 'host:toast', message: "Le lecteur Deezer ne répond pas. Deezer a peut-être changé son site : ouvre Deezer web (bouton en haut) pour vérifier." });
        }
      }
      return;
    }
    missingSince = 0;
    try {
      const rawSong = p.getCurrentSong ? p.getCurrentSong() : null;
      const currentTrack = mapRawSong(rawSong);
      const rawQueue = p.getTrackList ? p.getTrackList() : [];
      const queue = Array.isArray(rawQueue) ? rawQueue.slice(0, 60).map(mapRawSong).filter(Boolean) : [];
      const isPlaying = Boolean(p.isPlaying ? p.isPlaying() : false);
      const duration = Number(p.getDuration ? p.getDuration() : currentTrack?.duration || 0);
      let position = Number(p.getPosition ? p.getPosition() : 0);
      // Position renvoyée en millisecondes par certaines versions du lecteur
      if (duration > 0 && position > duration * 1.5) position /= 1000;
      const volume = Number(p.getVolume ? p.getVolume() : 0.85);
      const shuffle = Boolean(p.isShuffle ? p.isShuffle() : false);
      const repeat = Number(p.getRepeat ? p.getRepeat() : 0);

      postToHost({
        type: 'player:state',
        state: {
          isPlaying,
          position,
          duration,
          volume,
          shuffle,
          repeat,
          currentTrack,
          queue,
          queueIndex: Number(p.getTrackListIndex ? p.getTrackListIndex() : 0),
          audioQuality: currentTrack?.quality || 'HQ',
        },
      });
    } catch (_) {}
  }
  setInterval(pushState, 250);
  ['playing', 'pause', 'ended', 'seeked'].forEach((ev) =>
    document.addEventListener(ev, () => setTimeout(pushState, 0), true));

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSessionLoop);
  } else {
    initSessionLoop();
  }
})();
""";
}
