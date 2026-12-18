export type Language = 'fr' | 'en';

// Langue du système au premier lancement
export const SYSTEM_LANGUAGE: Language = navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';

let current: Language = SYSTEM_LANGUAGE;

export function setLanguage(lang: Language) {
  current = lang;
  document.documentElement.lang = lang;
}

// Texte français en clé, traduction anglaise en valeur
const EN: Record<string, string> = {
  // Fenêtre
  'Afficher la vue Web Deezer officielle': 'Show the official Deezer web page',
  'Désépingler du premier plan': 'Unpin from top',
  'Toujours au premier plan': 'Always on top',
  'Plein écran (F11)': 'Full screen (F11)',
  'Réduire': 'Minimize',
  'Restaurer': 'Restore',
  'Agrandir': 'Maximize',
  'Fermer': 'Close',

  // Accueil
  'Bienvenue sur Dizertoo': 'Welcome to Dizertoo',
  'Connecte ton compte Deezer officiel pour profiter de toute ta bibliothèque, du Flow et de la qualité HiFi dans une interface Liquid Glass avec fond animé audio-réactif.':
    'Sign in with your Deezer account to get your whole library, Flow and HiFi quality in a glass interface with a background that moves with the music.',
  'Se connecter à Deezer': 'Sign in to Deezer',
  'Connexion officielle sécurisée via WebView2 • Session mémorisée localement':
    'Official Deezer sign-in through WebView2 • Session kept on this PC',

  // Écran principal
  'Cliquer pour afficher les paroles': 'Click to show lyrics',
  'Karaoké': 'Karaoke',
  'Quitter': 'Exit',
  "Reprendre là où tu t'étais arrêté ?": 'Pick up where you left off?',
  'Reprendre': 'Resume',
  'Non': 'No',
  'Minuteur terminé, la musique est en pause': 'Timer done, music paused',
  'Mode caché actif — approche la souris en bas ou appuie sur Z / Échap':
    'Hidden mode on — move the mouse to the bottom or press Z / Esc',

  // Messages de la page Deezer
  'Radio lancée à partir de ce titre': 'Radio started from this track',
  'Impossible de lancer la radio de ce titre': "Couldn't start a radio from this track",
  'Le lecteur Deezer ne répond pas. Deezer a peut-être changé son site : ouvre Deezer web (bouton en haut) pour vérifier.':
    "The Deezer player isn't responding. Deezer may have changed its site: open Deezer Web (top button) to check.",

  // Barre du bas
  'Afficher / masquer les paroles': 'Show / hide lyrics',
  'Retirer des coups de cœur': 'Remove from favorites',
  'Ajouter aux coups de cœur': 'Add to favorites',
  'Lancer une radio à partir de ce titre': 'Start a radio from this track',
  'Aucune piste en lecture': 'Nothing playing',
  'Ouvre la bibliothèque pour lancer ton Flow': 'Open the library to start your Flow',
  'Lecture aléatoire': 'Shuffle',
  'Piste précédente': 'Previous track',
  'Pause (Espace)': 'Pause (Space)',
  'Lecture (Espace)': 'Play (Space)',
  'Piste suivante': 'Next track',
  'Répétition': 'Repeat',
  'Bibliothèque Deezer (B)': 'Deezer library (B)',
  'Paroles synchronisées (L)': 'Synced lyrics (L)',
  'Mode karaoké (K)': 'Karaoke mode (K)',
  'Style du fond animé & réglages': 'Background style & settings',
  'Volume : {v} %': 'Volume: {v} %',
  'Arrêt : {s}': 'Stops: {s}',
  'Minuteur de sommeil': 'Sleep timer',
  'Mes écoutes': 'My listening',
  'Mini-lecteur': 'Mini player',
  'Tout cacher pour admirer le fond animé (Z)': 'Hide everything to enjoy the background (Z)',
  'Cacher': 'Hide',
  'Arrêter la musique': 'Stop the music',
  'Dans {m} min': 'In {m} min',
  'Fin du titre': 'End of track',
  'Annuler le minuteur': 'Cancel timer',
  'Le volume baisse doucement pendant les 20 dernières secondes.': 'The volume fades out over the last 20 seconds.',
  'Ambiance visuelle': 'Background',
  'Réactivité audio': 'Audio reactivity',
  'Luminosité du fond': 'Background brightness',
  'Changer de fond tout seul': 'Change background automatically',
  'Économie (30 i/s)': 'Power saving (30 fps)',
  'Tempo détecté': 'Detected tempo',
  'Son': 'Sound',
  'Affichage': 'Display',
  'Langue': 'Language',
  'Paroles en mode caché': 'Lyrics in hidden mode',
  'Replier après choix': 'Collapse after choosing',
  'Fermer = continuer en fond': 'Close = keep playing in background',
  'Mode PC peu puissant': 'Low-end PC mode',
  'Auto-hide (inactivité)': 'Auto-hide (idle)',
  'Désactivé': 'Off',
  'À chaque titre': 'Every track',
  "Selon l'ambiance": 'By mood',
  'Sur batterie': 'On battery',
  'Toujours': 'Always',
  'Jamais': 'Never',

  // Fonds
  'Lampe à lave': 'Lava lamp',
  'Cire qui monte et descend': 'Rising and falling wax',
  'Dégradé': 'Gradient',
  'Couleurs de la pochette': 'Cover colors',
  'Anneau du spectre': 'Spectrum ring',
  'Aurore boréale': 'Northern lights',
  'Rideaux de lumière': 'Curtains of light',
  'Ondulations': 'Waves',
  'Collines sur le spectre': 'Hills on the spectrum',
  'Lumières floues': 'Soft lights',
  'Pluie': 'Rain',
  'Gouttes sur la vitre': 'Drops on the window',
  'Océan de nuit': 'Night ocean',
  'Lune et houle': 'Moon and swell',
  'Soleil et grille rétro': 'Retro sun and grid',
  'Brume': 'Mist',
  'Discret, pour le bureau': 'Quiet, for the office',
  "Feu d'artifice": 'Fireworks',
  'Calmes': 'Calm',
  'Énergiques': 'Energetic',
  'Ça éclate sur les basses': 'Bursts on the bass',
  'Brasier': 'Inferno',
  'Magma en fusion, métal': 'Molten magma, metal',
  'Orage': 'Storm',
  'Éclairs sur les kicks, rock': 'Lightning on the kicks, rock',
  'Laser show': 'Laser show',
  'Club, électro': 'Club, electro',
  'Caisson de basses': 'Subwoofer',
  'Pour le bass boost': 'For bass boost',
  'Rétro 2000': 'Retro 2000',
  'Formes au hasard, comme les vieux lecteurs': 'Random shapes, like old media players',

  // Bibliothèque
  'Coups de cœur': 'Favorites',
  'Recherche': 'Search',
  "File d'attente": 'Queue',
  'Synchroniser avec Deezer': 'Sync with Deezer',
  'Actualiser': 'Refresh',
  'Flow & Mix sur mesure': 'Your Flow & mixes',
  'Tes Playlists': 'Your playlists',
  'Tes Albums': 'Your albums',
  'Rechercher sur Deezer': 'Search Deezer',
  'Replier le panneau': 'Collapse panel',
  'Lancer mon Flow': 'Start my Flow',
  'Une bande-son infinie mêlant tes coups de cœur et de nouvelles pépites.':
    'An endless mix of your favorites and new finds.',
  'Écouter le Flow': 'Play Flow',
  'Mix & Radios rapides': 'Quick mixes & radios',
  'Mix faits pour toi': 'Mixes made for you',
  'Mon Flow': 'My Flow',
  'Lecture infinie personnalisée': 'Endless personal mix',
  'Flow Fête': 'Flow Party',
  'Flow Mélancolie': 'Flow Melancholy',
  'Calme, pour la lampe à lave': 'Calm, for the lava lamp',
  "De l'énergie": 'Energy boost',
  'Pour danser': 'To dance to',
  'Pour se concentrer': 'To focus',
  'Doux et triste': 'Soft and sad',
  'Fait à partir de tes coups de cœur': 'Made from your favorites',
  'Trier': 'Sort',
  'Ambiance et réglages': 'Look & settings',
  'Plus': 'More',
  'Tout cacher (Z)': 'Hide everything (Z)',
  'Ambiance': 'Look',
  'Réglages': 'Settings',
  'Ordre de la playlist': 'Playlist order',
  'Ajouts récents': 'Recently added',
  'Ajouts anciens': 'Oldest added',
  'Filtrer dans tes coups de cœur...': 'Filter your favorites...',
  'Tout lire': 'Play all',
  'Aucun coup de cœur chargé pour le moment.': 'No favorites loaded yet.',
  '{n} titres': '{n} tracks',
  'Lire la playlist': 'Play playlist',
  'Aléatoire': 'Shuffle',
  'Chargement des pistes...': 'Loading tracks...',
  "Lire l'album": 'Play album',
  'Titre, artiste, album ou playlist (Entrée pour chercher)...': 'Track, artist, album or playlist (Enter to search)...',
  'Chercher': 'Search',
  'Titres': 'Tracks',
  'La file d’attente est vide. Lance une playlist ou ton Flow !': 'The queue is empty. Start a playlist or your Flow!',

  // Paroles
  'Paroles indisponibles pour « {t} »': 'No lyrics for “{t}”',
  'Lance une musique pour afficher les paroles': 'Play something to see lyrics',
  'Paroles sans minutage{s} : pas de suivi pour ce titre': 'Unsynced lyrics{s}: no line tracking for this track',

  // Écoutes
  "Aujourd'hui": 'Today',
  '7 jours': '7 days',
  'Ce mois-ci': 'This month',
  "Rien encore. Un morceau compte dès 30 secondes d'écoute.": 'Nothing yet. A track counts after 30 seconds.',
  'Artistes du mois': 'Top artists this month',
  'Titres du mois': 'Top tracks this month',
  'Écoutés récemment': 'Recently played',

  // Mini-lecteur
  'Aucun morceau': 'Nothing playing',
  'Précédent': 'Previous',
  'Lecture / Pause': 'Play / Pause',
  'Suivant': 'Next',
};

// Traduit un texte français ; {x} est remplacé par vars.x
export function t(fr: string, vars?: Record<string, string | number>): string {
  let s = current === 'en' ? (EN[fr] ?? fr) : fr;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}
