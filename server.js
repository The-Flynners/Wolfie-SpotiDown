import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep running safely inside tmux even if SSH disconnects
process.on('SIGHUP', () => {});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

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

  // Mock /api/info for UI preview (supports track, album, and playlist URLs)
  if (req.method === 'GET' && reqUrl.pathname === '/api/info') {
    const target = reqUrl.searchParams.get('url')?.trim() || '';
    if (!target) {
      return sendJson(res, 400, { error: 'Please paste a valid Spotify URL.' });
    }

    if (/spotify\.com\/(album|playlist)\//i.test(target)) {
      return sendJson(res, 200, {
        type: target.includes('/album/') ? 'album' : 'playlist',
        title: 'Midnight Drive Vibes',
        owner: 'Wolfie-SpotiDown',
        cover: '',
        tracks: [
          { title: 'Starlight Echo', artist: 'Nova Wave', duration: '3:42', url: 'https://open.spotify.com/track/1' },
          { title: 'Neon Rain', artist: 'Synth Club', duration: '4:05', url: 'https://open.spotify.com/track/2' },
          { title: 'City Lights', artist: 'Lunar Beat', duration: '3:18', url: 'https://open.spotify.com/track/3' }
        ]
      });
    }

    return sendJson(res, 200, {
      type: 'track',
      title: 'Starlight Echo (Official Audio)',
      artist: 'Nova Wave',
      duration: '3:42',
      cover: '',
      url: target
    });
  }

  // Mock /api/download for UI preview
  if (req.method === 'POST' && reqUrl.pathname === '/api/download') {
    try {
      const { url } = await readJsonBody(req);
      if (!url) return sendJson(res, 400, { error: 'Track URL is required.' });
      return sendJson(res, 404, {
        error: 'Preview mode: backend audio engine is not connected yet.'
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // Mock /api/batch for UI preview
  if (req.method === 'POST' && reqUrl.pathname === '/api/batch') {
    try {
      const { urls = [] } = await readJsonBody(req);
      if (!Array.isArray(urls) || !urls.length) {
        return sendJson(res, 400, { error: 'Please select at least one track.' });
      }
      return sendJson(res, 404, {
        error: `Preview mode: ${urls.length} track(s) selected. Backend batch engine is not connected yet.`
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // Serve static frontend files from /public
  if (req.method === 'GET') {
    return serveStatic(reqUrl.pathname, res);
  }

  sendJson(res, 404, { error: 'Endpoint not found.' });
});

server.listen(PORT, HOST, () => {
  console.log(`\n⌬ Wolfie-SpotiDown ⌬ UI Preview running at: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}\n`);
});