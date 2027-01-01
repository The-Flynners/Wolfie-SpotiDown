/**
 * Wolfie-SpotiDown — Binary Detection, Safe Runner & Temp Utilities
 * Zero external npm dependencies. Supports Linux, Windows, and Termux.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const isWindows = process.platform === 'win32';

export const SPOTIFY_TEMP_DIR = path.join(os.tmpdir(), 'wolfie-spotidown');
export const SPOTIFY_TTL_MS = 10 * 60 * 1000;

async function findSpotifyBinary(name, fallbackDirs = []) {
  const exeName = isWindows && !name.endsWith('.exe') ? `${name}.exe` : name;

  for (const dir of fallbackDirs) {
    const localPath = path.join(dir, exeName);
    if (fs.existsSync(localPath)) return localPath;
  }

  try {
    const lookupCmd = isWindows ? 'where' : 'which';
    const { stdout } = await execFileAsync(lookupCmd, [exeName], { timeout: 5_000 });
    const firstMatch = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);

    if (firstMatch) return firstMatch;
  } catch {}

  return null;
}

export async function detectSpotifyBinaries({ localBinDir = null } = {}) {
  const dirs = [localBinDir, path.resolve(process.cwd(), 'bin')].filter(Boolean);

  const [ytdlp, ffmpeg, zip] = await Promise.all([
    findSpotifyBinary('yt-dlp', dirs),
    findSpotifyBinary('ffmpeg', dirs),
    findSpotifyBinary('zip', dirs)
  ]);

  return { ytdlp, ffmpeg, zip };
}

export async function requireSpotifyBinaries({
  needYtdlp = true,
  needFfmpeg = false,
  needZip = false,
  localBinDir = null
} = {}) {
  const bins = await detectSpotifyBinaries({ localBinDir });

  if (needYtdlp && !bins.ytdlp) {
    throw new Error(
      isWindows
        ? 'yt-dlp.exe not found in PATH or ./bin/.'
        : 'yt-dlp binary not found. Install it via your package manager (e.g. Arch Linux: sudo pacman -S yt-dlp).'
    );
  }

  if (needFfmpeg && !bins.ffmpeg) {
    throw new Error(
      isWindows
        ? 'ffmpeg.exe not found in PATH or ./bin/.'
        : 'ffmpeg binary not found. Install it via your package manager (e.g. Arch Linux: sudo pacman -S ffmpeg).'
    );
  }

  if (needZip && !bins.zip) {
    throw new Error(
      isWindows
        ? 'zip.exe not found in PATH or ./bin/.'
        : 'zip binary not found. Install it via your package manager (e.g. Arch Linux: sudo pacman -S zip).'
    );
  }

  return bins;
}

export async function runSpotifyYtDlp(args, options = {}) {
  const {
    timeout = 120_000,
    maxBuffer = 15 * 1024 * 1024,
    needFfmpeg = false,
    localBinDir = null
  } = options;

  const { ytdlp, ffmpeg } = await requireSpotifyBinaries({
    needYtdlp: true,
    needFfmpeg,
    localBinDir
  });

  const finalArgs = [...args];
  if (ffmpeg && needFfmpeg && !finalArgs.includes('--ffmpeg-location')) {
    finalArgs.unshift('--ffmpeg-location', ffmpeg);
  }

  return execFileAsync(ytdlp, finalArgs, { timeout, maxBuffer });
}

export async function runSpotifyFfmpeg(args, options = {}) {
  const {
    timeout = 60_000,
    maxBuffer = 10 * 1024 * 1024,
    localBinDir = null
  } = options;

  const { ffmpeg } = await requireSpotifyBinaries({
    needYtdlp: false,
    needFfmpeg: true,
    localBinDir
  });

  return execFileAsync(ffmpeg, args, { timeout, maxBuffer });
}

export async function runSpotifyZip(args, options = {}) {
  const {
    timeout = 120_000,
    maxBuffer = 10 * 1024 * 1024,
    localBinDir = null
  } = options;

  const { zip } = await requireSpotifyBinaries({
    needYtdlp: false,
    needZip: true,
    localBinDir
  });

  return execFileAsync(zip, args, { timeout, maxBuffer });
}

export function ensureSpotifyDir(dirPath = SPOTIFY_TEMP_DIR) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  return dirPath;
}

export function removeSpotifyFile(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {}
}

export function generateSpotifyId() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const randPart = Math.floor(100 + Math.random() * 900);
  return `${datePart}_${timePart}_${randPart}`;
}

export function sanitizeSpotifyFilename(rawName, fallback = 'Spotify_Track') {
  return String(rawName || fallback)
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim() || fallback;
}

export function cleanupSpotifyExpiredFiles(
  dirPath = SPOTIFY_TEMP_DIR,
  ttlMs = SPOTIFY_TTL_MS,
  extensions = ['.m4a', '.mp3', '.jpg', '.zip']
) {
  try {
    if (!fs.existsSync(dirPath)) return;
    const now = Date.now();
    for (const file of fs.readdirSync(dirPath)) {
      if (!extensions.some((ext) => file.endsWith(ext))) continue;
      const fullPath = path.join(dirPath, file);
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > ttlMs) {
        removeSpotifyFile(fullPath);
      }
    }
  } catch {}
}

export async function mapSpotifyConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function runner() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from(
    { length: Math.min(Math.max(1, limit), items.length) },
    () => runner()
  );
  await Promise.all(workers);
  return results;
}