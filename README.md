<div align="center">

# ⌬ Wolfie-SpotiDown ⌬

**Zero-dependency Spotify audio downloader with strict official matching, cover art embedding, and a clean SpotiDown-style Web UI.**

<p>
  <a href="https://www.npmjs.com/package/@the-flynners/wolfie-spotidown">
    <img src="https://img.shields.io/npm/v/@the-flynners/wolfie-spotidown?style=flat-square&logo=npm&logoColor=white&color=CB3837" alt="npm version" />
  </a>
  <a href="https://www.npmjs.com/package/@the-flynners/wolfie-spotidown">
    <img src="https://img.shields.io/npm/dt/@the-flynners/wolfie-spotidown?style=flat-square&logo=npm&logoColor=white&color=CC3534" alt="npm downloads" />
  </a>
  <a href="https://github.com/The-Flynners/Wolfie-SpotiDown">
    <img src="https://img.shields.io/badge/GitHub-The--Flynners%2FWolfie--SpotiDown-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub Repository" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Audio-M4A%20%7C%20MP3%20320K-1DB954?style=flat-square&logo=spotify&logoColor=white" alt="Audio Formats" />
  <img src="https://img.shields.io/badge/License-MIT-black?style=flat-square" alt="License" />
</p>

<br />

<!-- GitHub Profile Picture Centered -->
<a href="https://github.com/afh21-21">
  <img src="https://github.com/afh21-21.png?size=160" width="120" height="120" style="border-radius: 50%;" alt="The_Flynner's Profile" />
</a>

### Built by [The_Flynner's (`afh21-21`)](https://github.com/afh21-21)

</div>

---

## About

**Wolfie-SpotiDown** is a lightweight, zero-dependency Node.js web application and downloader module built on top of **[Wolfie-ytdlpkit](https://github.com/The-Flynners/Wolfie-ytdlpkit)**. It lets you save Spotify tracks, albums, and playlists cleanly with verified official audio, embedded Spotify cover art, and full metadata.

### Key Features
- **Strict Official Matching (`src/matcher.js`):** Rejects covers, remixes, slowed/reverb, karaoke, and random re-uploads—verifying official `- Topic`, `VEVO`, or artist channels plus duration and title checks.
- **High-Quality Audio (M4A & MP3 320K):** Defaults to native **M4A** (`ba[ext=m4a]`) to avoid double lossy compression and preserve clean bass, with an optional **MP3 (320Kbps)** export.
- **Cover Art & Metadata Embedding:** Automatically fetches official Spotify cover art and embeds it with `title`, `artist`, and `album` tags via `ffmpeg`.
- **Watermark Filenames:** Saves tracks cleanly as `Wolfie-SpotiDown - {Title} - {Artist}.{ext}`.
- **Batch ZIP Downloads:** Select up to 10 tracks from an album or playlist and download them bundled in a single ZIP archive.
- **Clean Web UI:** Ad-free, SpotiDown-inspired interface with inline Paste/Clear, live playlist filtering, HD cover download, and 10-minute automatic temp file cleanup.

> **Credits & Notice:** Powered by **[Wolfie-ytdlpkit](https://github.com/The-Flynners/Wolfie-ytdlpkit)**, **[yt-dlp](https://github.com/yt-dlp/yt-dlp)**, and **[FFmpeg](https://ffmpeg.org/)**. Not affiliated with Spotify AB.

---

## Prerequisites

Make sure `yt-dlp`, `ffmpeg`, and `zip` are installed and available in your system `PATH`:

- **Arch Linux:** `sudo pacman -S yt-dlp ffmpeg zip`
- **Ubuntu / Debian:** `sudo apt install yt-dlp ffmpeg zip`
- **Android (Termux):** `pkg install nodejs-lts ffmpeg python git zip -y && pip install -U yt-dlp`

---

## Installation & Quick Start

```bash
# Clone the repository (ensure Wolfie-ytdlpkit sits beside it)
git clone https://github.com/The-Flynners/Wolfie-SpotiDown.git
cd Wolfie-SpotiDown

# Start the local web server
npm start
```

Open **`http://localhost:3001`** in your browser, paste any Spotify track, album, or playlist URL, and click **Download**.

---

## How to Get the Spotify Link

### On PC
Open Spotify, find the track, album, or playlist you want to download, click the **3 dots** button, select **Share**, then click **Copy Link**.

<p align="center">
  <img src="./assets/copy-playlist-link.png" width="48%" alt="Copy Spotify Playlist Link" />
  <img src="./assets/copy-song-link.png" width="48%" alt="Copy Spotify Song Link" />
</p>

### On Phone (Android & iOS)
Open the Spotify app, tap the **3 dots** icon, select **Share**, and tap **Copy Link**.

<p align="center">
  <img src="./assets/copy-link-phone-1.png" width="32%" alt="Tap on the 3 dots icon" />
  <img src="./assets/copy-link-phone-2.png" width="32%" alt="Select Share" />
  <img src="./assets/copy-link-phone-3.png" width="32%" alt="Tap on Copy Link" />
</p>

---

## Architecture

```text
Browser UI (public/index.html + public/app.js)
                     │
                     ▼
        server.js (Node.js HTTP Server)
   ┌─────────────────┼─────────────────┐
   ▼                 ▼                 ▼
/api/info      /api/download      /api/batch
   │                 │                 │
   ▼                 ▼                 ▼
src/spotify.js  src/downloader.js  ZIP Packer
(Metadata)      (Cover + Tags)     (up to 10 tracks)
                     │
                     ▼
              src/matcher.js
        (Strict Official Verification)
                     │
                     ▼
       ../Wolfie-ytdlpkit/src/wolfie-core.js
```

---

## Project Structure

```text
Wolfie-SpotiDown/
├── .github/workflows/
│   └── publish-release.yml     # Automated npm Provenance & GitHub Releases
├── assets/
│   ├── copy-link-phone-1.png   # Phone guide: tap 3 dots
│   ├── copy-link-phone-2.png   # Phone guide: select Share
│   ├── copy-link-phone-3.png   # Phone guide: tap Copy Link
│   ├── copy-playlist-link.png  # PC guide: copy playlist link
│   └── copy-song-link.png      # PC guide: copy song link
├── public/
│   ├── index.html              # SpotiDown-style Web UI
│   ├── style.css               # Responsive styles
│   └── app.js                  # Frontend logic (M4A, MP3, Cover HD, ZIP)
├── src/
│   ├── spotify.js              # Spotify URL parser & metadata fetcher
│   ├── matcher.js              # Strict official audio matcher
│   └── downloader.js           # Audio downloader + cover/metadata embedder
├── server.js                   # Zero-dependency HTTP server
├── package.json
└── README.md
```

---

## License & Credits

* Created by **[The_Flynner's (`afh21-21`)](https://github.com/afh21-21)**.
* Built on **[Wolfie-ytdlpkit](https://github.com/The-Flynners/Wolfie-ytdlpkit)**.
* Powered by **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** and **[FFmpeg](https://ffmpeg.org/)**.
* Licensed under the **MIT License**.