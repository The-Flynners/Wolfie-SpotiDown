# Contributing to Wolfie-SpotiDown

Thanks for wanting to contribute! This project follows a **Zero Bloat, Total Control** approach. Please keep the following guidelines in mind before opening a Pull Request.

## Engineering Rules

1. **Zero External Runtime Dependencies:** Only use native Node.js modules (`node:*`). Do not add npm dependencies to `dependencies`.
2. **ES Modules:** Use clean ES Module syntax (`import` / `export`).
3. **Safe Process Execution:** Always invoke `yt-dlp` / `ffmpeg` using `execFile` with argument arrays—never construct shell command strings.
4. **No Third-Party Bloat:** No ads, tracking scripts, watermarks, or promotional links in the Web UI or CLI output.
5. **Cross-Platform Ready:** Changes should work cleanly on Linux, Windows, and Android (Termux).

## Local Setup

```bash
git clone [https://github.com/The-Flynners/Wolfie-SpotiDown.git](https://github.com/The-Flynners/Wolfie-SpotiDown.git)
cd Wolfie-SpotiDown
node server.js

```

Make sure `yt-dlp` and `ffmpeg` are installed and available in your `PATH`.

## Submitting Changes

1. Create a focused branch for your fix or feature:
```bash
git checkout -b fix/short-description

```


2. Test your changes locally in the browser (`http://localhost:3001`) on both desktop and mobile viewports.
3. Commit with a clear conventional message (e.g., `fix:`, `feat:`, `style:`, `docs:`, `chore:`).
4. Open a Pull Request explaining **what** changed and **why**.

## Release Process

Releases are automated via `.github/workflows/publish-release.yml` when a `v*` tag is pushed to GitHub. **Do not** manually bump `package.json` versions in feature PRs.
