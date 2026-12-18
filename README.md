<div align="center">

<img src="docs/logo.svg" width="96" alt="Dizertoo logo" />

# Dizertoo

**Your Deezer music, with backgrounds that dance to it.**<br/>
*Ta musique Deezer, avec des fonds qui dansent dessus.*

[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)
![Windows 10 / 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&logoColor=white)
![React](https://img.shields.io/badge/React-WebGL2-61DAFB?logo=react&logoColor=black)

[**⬇ Download / Télécharger**](../../releases/latest)

[English](#english) · [Français](#français)

<img src="docs/hero.jpg" alt="Dizertoo playing a track over the lava lamp background" width="100%" />

</div>

## 🎨 Backgrounds · Fonds animés

Ten real-time WebGL scenes that take their colors from the album cover and move with the bass, the kicks and the tempo.<br/>
*Dix scènes WebGL en temps réel qui prennent les couleurs de la pochette et bougent avec les basses, les kicks et le tempo.*

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/bg-lava.jpg" alt="Lava lamp" /><br/><b>Lava lamp</b> · <i>Lampe à lave</i></td>
    <td align="center" width="33%"><img src="docs/bg-aurora.jpg" alt="Northern lights" /><br/><b>Northern lights</b> · <i>Aurore boréale</i></td>
    <td align="center" width="33%"><img src="docs/bg-synth.jpg" alt="Synthwave" /><br/><b>Synthwave</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/bg-ocean.jpg" alt="Night ocean" /><br/><b>Night ocean</b> · <i>Océan de nuit</i></td>
    <td align="center"><img src="docs/bg-rain.jpg" alt="Rain" /><br/><b>Rain</b> · <i>Pluie</i></td>
    <td align="center"><img src="docs/bg-halo.jpg" alt="Halo" /><br/><b>Halo</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/bg-bokeh.jpg" alt="Bokeh" /><br/><b>Bokeh</b></td>
    <td align="center"><img src="docs/bg-dunes.jpg" alt="Waves" /><br/><b>Waves</b> · <i>Ondulations</i></td>
    <td align="center"><img src="docs/bg-mesh.jpg" alt="Gradient" /><br/><b>Gradient</b> · <i>Dégradé</i></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/bg-mist.jpg" alt="Mist" /><br/><b>Mist</b> · <i>Brume</i></td>
    <td colspan="2" align="center"><sub>Mist is the quiet one for the office.<br/><i>Brume est le fond discret pour le bureau.</i></sub></td>
  </tr>
</table>

---

## English

### ✨ Highlights

<table>
  <tr>
    <td width="50%"><img src="docs/karaoke.jpg" alt="Karaoke mode" /></td>
    <td width="50%"><img src="docs/settings.jpg" alt="Background settings" /></td>
  </tr>
  <tr>
    <td align="center"><b>Karaoke</b>: synced lyrics fill up as they are sung</td>
    <td align="center"><b>Settings</b>: background, reactivity, sound, language</td>
  </tr>
  <tr>
    <td><img src="docs/stats.jpg" alt="Listening stats" /></td>
    <td align="center"><img src="docs/mini.png" alt="Mini player" /><br/><br/><b>Mini player</b>: always on top, in a corner of the screen</td>
  </tr>
  <tr>
    <td align="center"><b>My listening</b>: time listened, top artists and tracks</td>
    <td></td>
  </tr>
</table>

- 🎵 **Your whole Deezer library**: Flow, favorites, playlists, albums, search, queue, HiFi.
- 🌈 **10 backgrounds** that follow the music. Reactivity goes from 0 % (calm) to 250 %. The background can change by itself on each track or with the mood.
- 🎤 **Synced lyrics and karaoke**, from Deezer, then LRCLIB.
- 🪟 **Feels like a real Windows app**: media keys, Windows media panel, tray icon, mini player. It keeps playing when you close the window.
- 🌙 **Sleep timer** with a fade-out, **resume** where you left off, **radio** from any track, **bass boost**.
- 🔋 **Office-friendly**: power saving at 30 fps on battery, a quiet background, adjustable brightness.
- 🇬🇧 🇫🇷 **English and French** interface.

### ⬇ Install

1. Download `Dizertoo-vX.Y.Z-win-x64.zip` from the [latest release](../../releases/latest).
2. Unzip it anywhere and run **`Dizertoo.exe`**. No installer is needed.
3. Click **Sign in to Deezer** and sign in on the official Deezer page. The app switches back by itself.

Requirements: Windows 10 (2004+) or Windows 11, the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (already on Windows 11), and a Deezer account.
Your session and settings stay on your PC, in `%LOCALAPPDATA%\Dizertoo`.

### ⌨ Shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| `Space` | Play / pause | `K` | Karaoke |
| `←` `→` | −5 s / +5 s | `Z` / `Esc` | Hidden mode: only the background stays |
| `B` | Library | `Ctrl + K` | Search |
| `L` | Lyrics | `F11` | Full screen |

### 🛠 Build from source

You need the .NET 10 SDK, Node.js 22 and pnpm.

```bash
cd ui && pnpm install && pnpm run build && cd ..
dotnet run --project src/Deezerto.App -c Release
```

`Lancer-Dizertoo.bat` builds and starts the app in one click. Pushing a `v*` tag publishes a release through GitHub Actions.

**How it works:** a .NET 10 WinForms window hosts two WebView2 views: the Deezer web player, hidden, and the React interface on top. The sound is captured with WASAPI loopback, analyzed by FFT (NAudio) and sent about 60 times per second to the WebGL2 shaders.

🤖 Built by Bast1enFR with the help of [Claude](https://claude.ai) (Anthropic).

### 📜 License

Dizertoo is free software under the **[GNU GPL v3](LICENSE)**. You can use, study, share and modify it for free. Any copy or modified version you share must stay under GPL-3.0, include its source code and keep the original credit. Nobody can turn it into closed software.

Copyright © 2026 Bast1enFR.

> Dizertoo is not affiliated with, endorsed by or connected to Deezer. "Deezer" is a trademark of its owner. Dizertoo runs on top of the Deezer website and may stop working if Deezer changes it.

---

## Français

### ✨ En bref

- 🎵 **Toute ta bibliothèque Deezer** : Flow, coups de cœur, playlists, albums, recherche, file d'attente, HiFi.
- 🌈 **10 fonds animés** qui suivent la musique. La réactivité va de 0 % (calme) à 250 %. Le fond peut changer tout seul à chaque titre ou selon l'ambiance.
- 🎤 **Paroles synchronisées et karaoké** : la ligne se remplit pendant le chant (Deezer, puis LRCLIB).
- 🪟 **Une vraie app Windows** : touches multimédia, panneau média de Windows, icône dans la zone de notification, mini-lecteur. La musique continue quand tu fermes la fenêtre.
- 🌙 **Minuteur de sommeil** avec baisse du volume, **reprise** là où tu t'étais arrêté, **radio** à partir d'un titre, **bass boost**.
- 📊 **Mes écoutes** : temps d'écoute, artistes et titres du mois, écoutés récemment.
- 🔋 **Pensé pour le bureau** : mode économie à 30 i/s sur batterie, fond discret, luminosité réglable.
- 🇫🇷 🇬🇧 Interface **en français ou en anglais** (menu ✨ → Affichage → Langue).

### ⬇ Installer

1. Télécharge `Dizertoo-vX.Y.Z-win-x64.zip` dans la [dernière release](../../releases/latest).
2. Dézippe-le où tu veux et lance **`Dizertoo.exe`**. Rien à installer.
3. Clique sur **Se connecter à Deezer** et connecte-toi sur la page officielle de Deezer. L'app revient toute seule.

Il faut Windows 10 (2004+) ou Windows 11, le [runtime WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) (déjà présent sur Windows 11) et un compte Deezer.
Ta session et tes réglages restent sur ton PC, dans `%LOCALAPPDATA%\Dizertoo`.

### ⌨ Raccourcis

| Touche | Action | Touche | Action |
|---|---|---|---|
| `Espace` | Lecture / pause | `K` | Karaoké |
| `←` `→` | −5 s / +5 s | `Z` / `Échap` | Mode caché : seul le fond reste |
| `B` | Bibliothèque | `Ctrl + K` | Recherche |
| `L` | Paroles | `F11` | Plein écran |

### 🛠 Compiler soi-même

Il faut le SDK .NET 10, Node.js 22 et pnpm.

```bash
cd ui && pnpm install && pnpm run build && cd ..
dotnet run --project src/Deezerto.App -c Release
```

`Lancer-Dizertoo.bat` compile et lance l'app en un clic. Pousser un tag `v*` publie une release via GitHub Actions.

**Comment ça marche :** une fenêtre .NET 10 WinForms contient deux vues WebView2 : le lecteur web de Deezer, caché, et l'interface React par-dessus. Le son est capté en boucle WASAPI, analysé par FFT (NAudio) et envoyé environ 60 fois par seconde aux shaders WebGL2.

🤖 Développé par Bast1enFR avec l'aide de [Claude](https://claude.ai) (Anthropic).

### 📜 Licence

Dizertoo est un logiciel libre sous **[licence GNU GPL v3](LICENSE)**. Tu peux l'utiliser, l'étudier, le partager et le modifier gratuitement. Toute copie ou version modifiée partagée doit rester sous GPL-3.0, avec son code source et le crédit d'origine. Personne ne peut en faire un logiciel fermé.

Copyright © 2026 Bast1enFR.

> Dizertoo n'est ni affilié à Deezer, ni soutenu par Deezer. « Deezer » est une marque de son propriétaire. Dizertoo passe par le site web de Deezer et peut cesser de marcher si Deezer le change.
