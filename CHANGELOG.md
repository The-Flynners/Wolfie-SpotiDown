# Changelog

All notable changes to **Wolfie-SpotiDown** are documented in this file.

## [2.4.2] - 2027-01-01
### Added
- Standalone `src/spotify-env.js` module for cross-platform binary detection (`yt-dlp`, `ffmpeg`, `zip`), safe `execFile` execution, automatic TTL cleanup, and batch concurrency (`147218f`).
- Public library entrypoint `src/index.js` exporting Spotify-scoped APIs (`getSpotifyInfo`, `downloadSpotifyTrack`, `downloadSpotifyBatch`, `removeSpotifyFile`, `detectSpotifyBinaries`, `requireSpotifyBinaries`, etc.) for direct Node.js and Baileys integration without starting `server.js` (`147218f`).
- Added `CONTRIBUTING.md` and `SECURITY.md` guidelines (`e67bbda`, `ac41ee0`).

### Changed
- Removed relative imports to external `Wolfie-ytdlpkit` directory so `@the-flynners/wolfie-spotidown` works independently inside `node_modules` with zero runtime dependencies (`147218f`).
- Updated `downloadSpotifyBatch` to process tracks concurrently using `mapSpotifyConcurrency` and pack archives via `runSpotifyZip` (`147218f`).
- Updated `server.js` to use `removeSpotifyFile` for temporary file cleanup (`147218f`).
- Bumped release version to `2.4.2`.

## [2.0.0] - 2027-01-01
### Changed
- Bumped package version to `2.0.0` (`31c09e3`).
- Aligned PC and mobile tutorial screenshots with equal-height grid columns (`859ddad`).
- Added automatic close behavior for FAQ accordion items so only one answer stays open at a time (`859ddad`).

## [1.0.8] - 2027-01-01
### Added
- Added GitHub Packages publishing support to the release workflow (`a9a26d2`).
- Added `MIT` `LICENSE` file (`c15c727`).

### Fixed
- Added GitHub Packages auth token handling to `.npmrc` (`79d1eb1`).
- Passed dedicated `.npmrc` via `--userconfig` in GitHub Actions to resolve `ENEEDAUTH` during GitHub Packages publishing (`13b2592`).

## [1.0.2] - 2027-01-01
### Added
- Updated `package.json` version to `1.0.2` and introduced `.github/workflows/publish-release.yml` for automated release publishing (`51a6207`).

### Fixed
- Cleaned up the checkout step in GitHub Actions to use standard `actions/checkout@v4` for SHA-1 repository compatibility (`48f70c4`).

## [Unreleased / Initial Development]
### Added
- Enhanced `downloader.js` to embed Spotify cover art and audio metadata into downloads (`b4d3707`).
- Updated `server.js` with cover art handling endpoints (`b4d3707`).
- Enhanced `index.html` with usage instructions, PC/mobile tutorial guides, and styles for track result cards (`b4d3707`).
- Refactored `app.js` and overall project code structure for readability and maintainability (`b4d3707`, `642cf89`).
- Added initial server, frontend, and stylesheet files (`6454fd7`).
- Initialized repository with basic structure and essential project files (`613a756`).
