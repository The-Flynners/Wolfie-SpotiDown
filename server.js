import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getSpotifyInfo } from './src/spotify.js';
import {
  downloadSpotifyTrack,
  downloadSpotifyBatch,
  removeFileSafe
} from './src/downloader.js';

// Keep running safely inside tmux even if SSH disconnects
process.on('SIGHUP', () => {});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const TOKEN_TTL_MS = 10 * 60 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

// In-memory store for temporary download tokens
const downloadStore = new Map();

// Periodically purge expired download tokens and temp files
setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of downloadStore.entries()) {
    if (now >= entry.expiresAt) {
      removeFileSafe(entry.filePath);
      downloadStore.delete(token);
    }
  }
}, 60_000).unref();

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) reject(new Error('Payload too large.'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON format.'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeHeaderFilename(name) {
  return String(name || 'track.mp3').replace(/[/\\?%*:|"<>]/g, '').trim() || 'track.mp3';
}

function registerDownloadToken(filePath, fileName, mimeType) {
  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const stat = fs.statSync(filePath);

  downloadStore.set(token, {
    filePath,
    fileName,
    mimeType,
    size: stat.size,
    expiresAt
  });

  return {
    token,
    downloadUrl: `/api/download/${token}`,
    fileName,
    sizeBytes: stat.size,
    expiresAt,
    ttlSeconds: Math.floor(TOKEN_TTL_MS / 1000)
  };
}

function serveStatic(reqPath, res) {
  const safePath = path.normalize(reqPath === '/' ? '/index.html' : reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // Fetch Spotify track, album, or playlist metadata
  if (req.method === 'GET' && reqUrl.pathname === '/api/info') {
    const target = reqUrl.searchParams.get('url')?.trim() || '';
    if (!target) {
      return sendJson(res, 400, { error: 'Please paste a valid Spotify URL.' });
    }

    try {
      const info = await getSpotifyInfo(target);
      return sendJson(res, 200, info);
    } catch (err) {
      return sendJson(res, 400, {
        error: err.message || 'Unable to load Spotify metadata for this link.'
      });
    }
  }

  // Single track MP3 download (strict official only)
  if (req.method === 'POST' && reqUrl.pathname === '/api/download') {
    try {
      const { url, quality = '320K', format = 'm4a' } = await readJsonBody(req);
if (!url) return sendJson(res, 400, { error: 'Track URL is required.' });

const result = await downloadSpotifyTrack(url, {
  quality: String(quality),
  format,
  autoCleanupMs: TOKEN_TTL_MS
});

const mimeType = result.ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg';
const downloadName = sanitizeHeaderFilename(result.fileName || `track.${result.ext || 'mp3'}`);
return sendJson(res, 200, registerDownloadToken(result.filePath, downloadName, mimeType));
    } catch (err) {
      const status = /not available/i.test(err.message) ? 404 : 500;
      return sendJson(res, status, {
        error: err.message || 'Official audio version is not available for this track.'
      });
    }
  }

  // Batch MP3 download bundled as a ZIP archive (up to 10 tracks)
  if (req.method === 'POST' && reqUrl.pathname === '/api/batch') {
    try {
      const { url, quality = '320K', format = 'm4a' } = await readJsonBody(req);
      const cleanUrls = (Array.isArray(urls) ? urls : [])
        .map((u) => String(u || '').trim())
        .filter(Boolean)
        .slice(0, 10);

      if (!cleanUrls.length) {
        return sendJson(res, 400, { error: 'Please select at least one track.' });
      }

      const result = await downloadSpotifyBatch(cleanUrls, {
        concurrency: 2,
        maxItems: 10,
        quality: String(quality),
        autoCleanupMs: TOKEN_TTL_MS
      });

      const tokenPayload = registerDownloadToken(
        result.zipPath,
        sanitizeHeaderFilename(result.fileName || 'Wolfie-SpotiDown_Tracks.zip'),
        'application/zip'
      );

      return sendJson(res, 200, {
        ...tokenPayload,
        count: result.count,
        failed: result.failed
      });
    } catch (err) {
      const status = /no official/i.test(err.message) ? 404 : 500;
      return sendJson(res, status, {
        error: err.message || 'Failed to prepare batch download.'
      });
    }
  }

  // Stream prepared MP3 or ZIP file via token
  if (req.method === 'GET' && reqUrl.pathname.startsWith('/api/download/')) {
    const token = reqUrl.pathname.slice('/api/download/'.length).trim();
    const entry = downloadStore.get(token);

    if (!entry) {
      return sendJson(res, 404, { error: 'Download link expired or not found.' });
    }

    if (Date.now() >= entry.expiresAt || !fs.existsSync(entry.filePath)) {
      removeFileSafe(entry.filePath);
      downloadStore.delete(token);
      return sendJson(res, 410, { error: 'Download link has expired.' });
    }

    const encodedName = encodeURIComponent(entry.fileName);
    res.writeHead(200, {
      'Content-Type': entry.mimeType || 'application/octet-stream',
      'Content-Length': entry.size,
      'Content-Disposition': `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`,
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(entry.filePath).pipe(res);
    return;
  }

  // Serve static frontend files from /public
  if (req.method === 'GET') {
    return serveStatic(reqUrl.pathname, res);
  }

  sendJson(res, 404, { error: 'Endpoint not found.' });
});

server.listen(PORT, HOST, () => {
  console.log(`\n⌬ Wolfie-SpotiDown ⌬ running at: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}\n`);
});