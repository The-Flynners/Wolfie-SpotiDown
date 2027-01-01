/**
 * Wolfie-SpotiDown — Multifunctional Audio Downloader Engine
 * Reuses local Wolfie-ytdlpkit modules with zero extra npm dependencies.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  searchYouTube,
  downloadAudio,
  downloadAudioBatch
} from '../../Wolfie-ytdlpkit/src/wolfie-core.js';
import { removeFileSafe, ensureDir, generateTimestampId } from '../../Wolfie-ytdlpkit/src/wolfie-utils.js';
import { getSpotifyInfo } from './spotify.js';
import { matchStrictOfficial } from './matcher.js';

const execFileAsync = promisify(execFile);
const DEFAULT_TEMP_DIR = path.join(os.tmpdir(), 'wolfie-spotidown');
const DEFAULT_TTL_MS = 10 * 60 * 1000;

export { removeFileSafe };

/**
 * Resolve a Spotify track URL to a strict official audio target URL.
 * @param {string} spotifyUrl
 */
export async function resolveOfficialTrack(spotifyUrl) {
  const track = await getSpotifyInfo(spotifyUrl);
  if (track.type !== 'track') {
    throw new Error('Please provide a single Spotify track URL.');
  }

  const primaryArtist = String(track.artist || '').split(',')[0].trim();
  const query = `${track.title} ${primaryArtist} topic`.trim();
  const candidates = await searchYouTube(query, 10);
  const matched = matchStrictOfficial(track, candidates);

  return {
    track,
    targetUrl: matched.url
  };
}

/**
 * Download a single Spotify track as MP3 (strict official only).
 * @param {string} spotifyUrl
 * @param {object} options
 */
export async function downloadSpotifyTrack(
  spotifyUrl,
  {
    quality = '320K',
    format = 'm4a',
    outputDir = DEFAULT_TEMP_DIR,
    autoCleanupMs = DEFAULT_TTL_MS
  } = {}
) {
  const { track, targetUrl } = await resolveOfficialTrack(spotifyUrl);
  const result = await downloadAudio(targetUrl, {
    quality: String(quality),
    format,
    outputDir: ensureDir(outputDir),
    autoCleanupMs,
    embedMetadata: true
  });

  const ext = result.ext || format || 'mp3';
  const cleanFileName = `${track.title} - ${track.artist}.${ext}`
    .replace(/[/\\?%*:|"<>]/g, '')
    .trim();

  return {
    ...result,
    fileName: cleanFileName || result.fileName,
    title: track.title,
    artist: track.artist
  };
}

/**
 * Download multiple Spotify tracks (strict official) and bundle them into a ZIP archive.
 * @param {string[]} spotifyUrls
 * @param {object} options
 */
export async function downloadSpotifyBatch(
  spotifyUrls,
  {
    concurrency = 2,
    maxItems = 10,
    quality = '320K',
    format = 'm4a',
    outputDir = DEFAULT_TEMP_DIR,
    autoCleanupMs = DEFAULT_TTL_MS
  } = {}
) {
  const targetDir = ensureDir(outputDir);
  const uniqueUrls = [...new Set(spotifyUrls.map((u) => String(u || '').trim()).filter(Boolean))].slice(0, maxItems);

  const targets = [];
  const failed = [];

  for (let i = 0; i < uniqueUrls.length; i++) {
    try {
      const { track, targetUrl } = await resolveOfficialTrack(uniqueUrls[i]);
      targets.push({
        url: targetUrl,
        title: `${track.artist} - ${track.title}`,
        uploader: track.artist
      });
    } catch (err) {
      failed.push({
        index: i + 1,
        target: uniqueUrls[i],
        error: err.message || 'Official audio version is not available for this track.'
      });
    }
  }

  if (!targets.length) {
    throw new Error('No official audio versions were found for the selected tracks.');
  }

  const { ready, failed: dlFailed } = await downloadAudioBatch(targets, {
    concurrency,
    maxItems,
    quality: String(quality),
    outputDir: targetDir,
    autoCleanupMs
  });

  const allFailed = [...failed, ...dlFailed];
  if (!ready.length) {
    throw new Error('Failed to prepare MP3 files for the selected tracks.');
  }

  const zipPath = path.join(targetDir, `Wolfie-SpotiDown_${generateTimestampId()}.zip`);
  const filePaths = ready.map((item) => item.filePath).filter((p) => fs.existsSync(p));

  await execFileAsync('zip', ['-j', zipPath, ...filePaths], { timeout: 120_000 });

  // Clean up individual MP3 files after packing the ZIP
  for (const fp of filePaths) removeFileSafe(fp);

  if (autoCleanupMs > 0) {
    setTimeout(() => removeFileSafe(zipPath), autoCleanupMs).unref();
  }

  return {
    zipPath,
    fileName: 'Wolfie-SpotiDown_Tracks.zip',
    count: ready.length,
    failed: allFailed,
    cleanup: () => removeFileSafe(zipPath)
  };
}