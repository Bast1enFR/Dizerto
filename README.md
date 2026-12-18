# Dizerto

**English** · [Français](#français)

A Windows music player for your Deezer account, with animated backgrounds that move with the music.

Dizerto is not affiliated with or endorsed by Deezer. It runs on top of the Deezer website and may stop working if Deezer changes its site.

## Download

1. Get the latest `Dizerto-vX.Y.Z-win-x64.zip` from [Releases](../../releases).
2. Unzip it anywhere and run `Dizerto.exe`.

Requirements: Windows 10 (version 2004 or later) or Windows 11, and the Microsoft Edge WebView2 Runtime (already installed on Windows 11). You also need a Deezer account.

## First launch

1. Click **Sign in to Deezer**. The official Deezer sign-in page opens.
2. Sign in as usual. Your session is stored on your PC in `%LOCALAPPDATA%\Deezerto\WebView2Data`.
3. The app switches back by itself and loads your favorites, playlists, albums and Flow.

## Features

**Backgrounds** (✨ menu). There are 10 backgrounds: Lava lamp, Gradient, Halo, Northern lights, Waves, Bokeh, Rain, Night ocean, Synthwave and Mist. Mist is the quiet one for the office. Colors come from the album cover.
- Audio reactivity from 0 % (calm, no reaction to the sound) to 250 %.
- Background brightness, and automatic background change (on every track, or by mood).
- The detected tempo (BPM) makes the background pulse on the beat.
- Power saving runs at 30 fps, either always or only on battery.

**Listening**
- Windows media panel and keyboard media keys.
- Tray icon. Closing the window keeps the music playing (you can turn this off).
- Mini player: a small always-on-top window.
- Sleep timer: 15 to 90 min or end of track, with a fade-out.
- Resume where you left off, and start a radio from the current track.
- Listening stats: today, this week, this month, top artists and tracks.
- Bass boost.
- Synced lyrics (Deezer, then LRCLIB) and a karaoke mode where the current line fills up as it is sung.
- French or English interface (✨ menu → Display → Language).

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `B` | Library |
| `L` | Lyrics |
| `K` | Karaoke |
| `Z` / `Esc` | Hidden mode (only the background stays) |
| `Ctrl + K` | Search |
| `F11` | Full screen |
| `←` / `→` | Back / forward 5 seconds |

## Build from source

You need the .NET 10 SDK, Node.js 22 and pnpm.

```
cd ui
pnpm install
pnpm run build
cd ..
dotnet build src/Deezerto.App -c Release
```

Or double-click `Lancer-Deezerto.bat`. The UI build writes to `src/Deezerto.App/wwwroot`.

Stack: .NET 10 WinForms + WebView2, WASAPI loopback capture with FFT (NAudio), and a React + Vite + WebGL2 interface.

---

## Français

[English](#dizerto) · **Français**

Un lecteur de musique Windows pour ton compte Deezer, avec des fonds animés qui bougent avec la musique.

Dizerto n'est ni affilié à Deezer ni soutenu par Deezer. Il passe par le site web de Deezer et peut cesser de marcher si Deezer change son site.

## Télécharger

1. Prends le dernier `Dizerto-vX.Y.Z-win-x64.zip` dans les [Releases](../../releases).
2. Dézippe-le où tu veux et lance `Dizerto.exe`.

Il faut Windows 10 (version 2004 ou plus récente) ou Windows 11, et le runtime Microsoft Edge WebView2 (déjà présent sur Windows 11). Il faut aussi un compte Deezer.

## Premier lancement

1. Clique sur **Se connecter à Deezer**. La page de connexion officielle de Deezer s'ouvre.
2. Connecte-toi comme d'habitude. Ta session reste sur ton PC, dans `%LOCALAPPDATA%\Deezerto\WebView2Data`.
3. L'app revient toute seule et charge tes coups de cœur, tes playlists, tes albums et ton Flow.

## Fonctions

**Fonds animés** (menu ✨). Il y a 10 fonds : Lampe à lave, Dégradé, Halo, Aurore boréale, Ondulations, Bokeh, Pluie, Océan de nuit, Synthwave et Brume. Brume est le fond discret pour le bureau. Les couleurs viennent de la pochette.
- Réactivité de 0 % (fond calme, sans réaction au son) à 250 %.
- Luminosité du fond, et changement de fond automatique (à chaque titre, ou selon l'ambiance).
- Le tempo détecté (BPM) fait respirer le fond sur le temps.
- Le mode économie tourne à 30 images par seconde, toujours ou seulement sur batterie.

**Écoute**
- Panneau média de Windows et touches multimédia du clavier.
- Icône dans la zone de notification. Fermer la fenêtre laisse la musique tourner (désactivable).
- Mini-lecteur : petite fenêtre toujours au premier plan.
- Minuteur de sommeil : 15 à 90 min ou fin du titre, avec baisse progressive du volume.
- Reprise là où tu t'étais arrêté, et radio à partir du titre en cours.
- Mes écoutes : aujourd'hui, la semaine, le mois, artistes et titres du mois.
- Bass boost.
- Paroles synchronisées (Deezer, puis LRCLIB), et un mode karaoké où la ligne en cours se remplit pendant le chant.
- Interface en français ou en anglais (menu ✨ → Affichage → Langue).

## Raccourcis clavier

| Touche | Action |
|---|---|
| `Espace` | Lecture / pause |
| `B` | Bibliothèque |
| `L` | Paroles |
| `K` | Karaoké |
| `Z` / `Échap` | Mode caché (seul le fond reste) |
| `Ctrl + K` | Recherche |
| `F11` | Plein écran |
| `←` / `→` | Reculer / avancer de 5 secondes |

## Compiler soi-même

Il faut le SDK .NET 10, Node.js 22 et pnpm.

```
cd ui
pnpm install
pnpm run build
cd ..
dotnet build src/Deezerto.App -c Release
```

Ou double-clique sur `Lancer-Deezerto.bat`. La compilation de l'interface écrit dans `src/Deezerto.App/wwwroot`.

Technique : .NET 10 WinForms + WebView2, capture audio WASAPI en boucle avec FFT (NAudio), interface React + Vite + WebGL2.
