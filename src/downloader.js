/**
 * Wolfie-SpotiDown — Standalone Spotify Audio Downloader Engine
 * Zero external npm dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { getSpotifyInfo } from './spotify.js';
import { matchStrictOfficial } from './matcher.js';
import {
  SPOTIFY_TEMP_DIR,
  SPOTIFY_TTL_MS,
  runSpotifyYtDlp,
  runSpotifyFfmpeg,
  runSpotifyZip,
  ensureSpotifyDir,
  removeSpotifyFile,
  generateSpotifyId,
  sanitizeSpotifyFilename,
  cleanupSpotifyExpiredFiles,
  mapSpotifyConcurrency
} from './wolfie-detect.js';

export { removeSpotifyFile };

async function searchSpotifyCandidates(query, limit = 10, { localBinDir = null } = {}) {
  const { stdout } = await runSpotifyYtDlp(
    ['--flat-playlist', '--dump-json', '--no-warnings', `ytsearch${limit}:${query}`],
    { timeout: 30_000, maxBuffer: 10 * 1024 * 1024, localBinDir }
  );

  return stdout
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const item = JSON.parse(line);
      return {
        videoId: item.id,
        url: item.webpage_url || item.url || `https://www.youtube.com/watch?v=${item.id}`,
        title: item.title || 'Untitled',
        durationSec: Number(item.duration || 0),
        author: { name: item.uploader || item.channel || '' }
      };
    });
}

async function embedSpotifyCoverAndTags(filePath, track, ext, { localBinDir = null } = {}) {
  if (!track.cover) return filePath;

  const tempDir = path.dirname(filePath);
  const coverPath = path.join(tempDir, `cover_${generateSpotifyId()}.jpg`);
  const taggedPath = path.join(tempDir, `tagged_${generateSpotifyId()}.${ext}`);

  try {
    const res = await fetch(track.cover);
    if (!res.ok) return filePath;
    fs.writeFileSync(coverPath, Buffer.from(await res.arrayBuffer()));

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

    await runSpotifyFfmpeg(args, { timeout: 60_000, localBinDir });
    if (fs.existsSync(taggedPath)) {
      removeSpotifyFile(filePath);
      return taggedPath;
    }
  } catch {
  } finally {
    removeSpotifyFile(coverPath);
  }
  return filePath;
}

export async function resolveSpotifyOfficial(url, { localBinDir = null } = {}) {
  const track = await getSpotifyInfo(url);
  if (track.type !== 'track') {
    throw new Error('Please provide a single Spotify track URL.');
  }

  const primaryArtist = String(track.artist || '').split(',')[0].trim();
  const query = `${track.title} ${primaryArtist} topic`.trim();
  const candidates = await searchSpotifyCandidates(query, 10, { localBinDir });
  const matched = matchStrictOfficial(track, candidates);

  return { track, targetUrl: matched.url };
}

export async function downloadSpotifyTrack(
  url,
  {
    quality = '320K',
    format = 'm4a',
    outputDir = SPOTIFY_TEMP_DIR,
    autoCleanupMs = SPOTIFY_TTL_MS,
    localBinDir = null
  } = {}
) {
  const targetDir = ensureSpotifyDir(outputDir);
  if (autoCleanupMs > 0) cleanupSpotifyExpiredFiles(targetDir, autoCleanupMs);

  const { track, targetUrl } = await resolveSpotifyOfficial(url, { localBinDir });
  const ext = format === 'mp3' ? 'mp3' : 'm4a';
  const rawFilePath = path.join(targetDir, `${generateSpotifyId()}.${ext}`);

  const args = ['--no-playlist', '--no-warnings'];
  if (ext === 'm4a') {
    args.push('-f', 'ba[ext=m4a]/ba');
  } else {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', String(quality));
  }
  args.push('-o', rawFilePath, targetUrl);

  await runSpotifyYtDlp(args, {
    timeout: 180_000,
    needFfmpeg: ext === 'mp3',
    localBinDir
  });

  if (!fs.existsSync(rawFilePath)) {
    throw new Error('yt-dlp failed to generate the audio file.');
  }

  const finalFilePath = await embedSpotifyCoverAndTags(rawFilePath, track, ext, { localBinDir });
  const fileName = `${sanitizeSpotifyFilename(`Wolfie-SpotiDown - ${track.title} - ${track.artist}`)}.${ext}`;

  if (autoCleanupMs > 0) {
    setTimeout(() => removeSpotifyFile(finalFilePath), autoCleanupMs).unref();
  }

  return {
    filePath: finalFilePath,
    fileName,
    title: track.title,
    artist: track.artist,
    cover: track.cover,
    ext,
    cleanup: () => removeSpotifyFile(finalFilePath)
  };
}

export async function downloadSpotifyBatch(
  urls,
  {
    concurrency = 2,
    maxItems = 10,
    quality = '320K',
    format = 'm4a',
    outputDir = SPOTIFY_TEMP_DIR,
    autoCleanupMs = SPOTIFY_TTL_MS,
    localBinDir = null
  } = {}
) {
  const targetDir = ensureSpotifyDir(outputDir);
  if (autoCleanupMs > 0) cleanupSpotifyExpiredFiles(targetDir, autoCleanupMs);

  const uniqueUrls = [
    ...new Set((Array.isArray(urls) ? urls : []).map((u) => String(u || '').trim()).filter(Boolean))
  ].slice(0, maxItems);

  const failed = [];
  const results = await mapSpotifyConcurrency(uniqueUrls, concurrency, async (url, idx) => {
    try {
      return await downloadSpotifyTrack(url, {
        quality,
        format,
        outputDir: targetDir,
        autoCleanupMs: 0,
        localBinDir
      });
    } catch (err) {
      failed.push({
        index: idx + 1,
        url,
        error: err?.message || 'Official audio version is not available for this track.'
      });
      return null;
    }
  });

  const ready = results.filter(Boolean);
  if (!ready.length) {
    throw new Error('No official audio versions were found for the selected tracks.');
  }

  const zipPath = path.join(targetDir, `Wolfie-SpotiDown_${generateSpotifyId()}.zip`);
  const filePaths = ready.map((r) => r.filePath).filter((p) => fs.existsSync(p));

  await runSpotifyZip(['-j', zipPath, ...filePaths], { timeout: 120_000, localBinDir });
  for (const fp of filePaths) removeSpotifyFile(fp);

  if (autoCleanupMs > 0) {
    setTimeout(() => removeSpotifyFile(zipPath), autoCleanupMs).unref();
  }

  return {
    zipPath,
    fileName: 'Wolfie-SpotiDown_Tracks.zip',
    count: ready.length,
    failed,
    cleanup: () => removeSpotifyFile(zipPath)
  };
}