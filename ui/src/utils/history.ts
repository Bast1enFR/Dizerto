export interface HistoryEntry {
  id: string;
  title: string;
  artist: string;
  cover: string;
  ts: number; // fin d'écoute, ms
  sec: number; // secondes écoutées
}

export interface ListeningStats {
  todayMin: number;
  weekMin: number;
  monthMin: number;
  topArtists: { name: string; min: number }[];
  topTracks: { entry: HistoryEntry; count: number }[];
  recent: HistoryEntry[];
}

const KEY = 'deezerto.history.v1';
const MAX = 2000;
const DAY = 86400000;

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function addHistory(entry: HistoryEntry) {
  const list = loadHistory();
  list.push(entry);
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // Stockage plein : on garde l'historique tel quel
  }
}

export function computeStats(list: HistoryEntry[], now: number): ListeningStats {
  const d = new Date(now);
  const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const weekStart = now - 7 * DAY;

  let today = 0;
  let week = 0;
  let month = 0;
  const artists = new Map<string, number>();
  const tracks = new Map<string, { entry: HistoryEntry; count: number }>();

  for (const e of list) {
    if (e.ts >= todayStart) today += e.sec;
    if (e.ts >= weekStart) week += e.sec;
    if (e.ts >= monthStart) {
      month += e.sec;
      artists.set(e.artist, (artists.get(e.artist) ?? 0) + e.sec);
      const t = tracks.get(e.id);
      if (t) {
        t.count++;
        t.entry = e;
      } else {
        tracks.set(e.id, { entry: e, count: 1 });
      }
    }
  }

  return {
    todayMin: Math.round(today / 60),
    weekMin: Math.round(week / 60),
    monthMin: Math.round(month / 60),
    topArtists: [...artists.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, sec]) => ({ name, min: Math.round(sec / 60) })),
    topTracks: [...tracks.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    recent: list.slice(-20).reverse(),
  };
}
