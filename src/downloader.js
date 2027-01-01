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
import {
  removeFileSafe,
  ensureDir,
  generateTimestampId
} from '../../Wolfie-ytdlpkit/src/wolfie-utils.js';
import { getSpotifyInfo } from './spotify.js';
import { matchStrictOfficial } from './matcher.js';

const execFileAsync = promisify(execFile);
const DEFAULT_TEMP_DIR = path.join(os.tmpdir(), 'wolfie-spotidown');
const DEFAULT_TTL_MS = 10 * 60 * 1000;

export { removeFileSafe };

/**
 * Download Spotify cover art and embed it with ID3/MP4 tags via ffmpeg.
 */
async function embedCoverAndMetadata(filePath, track, ext) {
  if (!track.cover) return filePath;

  const tempDir = path.dirname(filePath);
  const coverPath = path.join(tempDir, `cover_${generateTimestampId()}.jpg`);
  const taggedPath = path.join(tempDir, `tagged_${generateTimestampId()}.${ext}`);

  try {
    const res = await fetch(track.cover);
    if (!res.ok) return filePath;
    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(coverPath, buffer);

    const args = ['-y', '-i', filePath, '-i', coverPath, '-map', '0:a', '-map', '1:v', '-c', 'copy'];

    if (ext === 'm4a') {
      args.push('-disposition:v:0', 'attached_pic');
    } else {
      args.push(
        '-id3v2_version', '3',
        '-metadata:s:v', 'title=Album cover',
        '-metadata:s:v', 'comment=Cover (front)'
      );
    }

    args.push(
      '-metadata', `title=${track.title || ''}`,
      '-metadata', `artist=${track.artist || ''}`,
      '-metadata', `album=${track.album || track.title || ''}`,
      taggedPath
    );

    await execFileAsync('ffmpeg', args, { timeout: 60_000 });
    if (fs.existsSync(taggedPath)) {
      removeFileSafe(filePath);
      return taggedPath;
    }
  } catch {
    // Fallback to original file if embedding fails
  } finally {
    removeFileSafe(coverPath);
  }
  return filePath;
}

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
 * Download a single Spotify track as M4A or MP3 (strict official only).
 * Embeds Spotify cover art and metadata, with Wolfie-SpotiDown watermark filename.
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
    embedMetadata: false
  });

  const ext = result.ext || format || 'm4a';
  const finalFilePath = await embedCoverAndMetadata(result.filePath, track, ext);

  const cleanFileName = `Wolfie-SpotiDown - ${track.title} - ${track.artist}.${ext}`
    .replace(/[/\\?%*:|"<>]/g, '')
    .trim();

  if (autoCleanupMs > 0 && finalFilePath !== result.filePath) {
    setTimeout(() => removeFileSafe(finalFilePath), autoCleanupMs).unref();
  }

  return {
    ...result,
    filePath: finalFilePath,
    fileName: cleanFileName || result.fileName,
    title: track.title,
    artist: track.artist,
    ext
  };
}

/**
 * Download multiple Spotify tracks (strict official) and bundle them into a ZIP archive.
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
  const uniqueUrls = [
    ...new Set(spotifyUrls.map((u) => String(u || '').trim()).filter(Boolean))
  ].slice(0, maxItems);

  const targets = [];
  const failed = [];

  for (let i = 0; i < uniqueUrls.length; i++) {
    try {
      const { track, targetUrl } = await resolveOfficialTrack(uniqueUrls[i]);
      targets.push({
        url: targetUrl,
        title: `Wolfie-SpotiDown - ${track.title} - ${track.artist}`,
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
    format,
    outputDir: targetDir,
    autoCleanupMs
  });

  const allFailed = [...failed, ...dlFailed];
  if (!ready.length) {
    throw new Error('Failed to prepare audio files for the selected tracks.');
  }

  const zipPath = path.join(targetDir, `Wolfie-SpotiDown_${generateTimestampId()}.zip`);
  const filePaths = ready.map((item) => item.filePath).filter((p) => fs.existsSync(p));

  await execFileAsync('zip', ['-j', zipPath, ...filePaths], { timeout: 120_000 });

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