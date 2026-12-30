/**
 * Wolfie-SpotiDown — Frontend UI Controller
 * Handles clipboard paste/clear, Spotify URL lookup, single-track downloads,
 * album/playlist filtering, and batch selection.
 */

const form = document.getElementById('spotifyForm');
const urlInput = document.getElementById('url');
const pasteBtn = document.getElementById('pasteBtn');
const clearBtn = document.getElementById('clearBtn');
const sendBtn = document.getElementById('sendBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const alertBox = document.getElementById('alert');
const downloadSection = document.getElementById('download-section');

// Toggle Paste / Clear button visibility based on input value
function syncInputButtons() {
  const hasValue = urlInput.value.trim().length > 0;
  pasteBtn.style.display = hasValue ? 'none' : 'flex';
  clearBtn.style.display = hasValue ? 'flex' : 'none';
}

// Show or hide the warning alert banner
function showAlert(message = '') {
  if (!message) {
    alertBox.textContent = '';
    alertBox.classList.remove('active');
    return;
  }
  alertBox.textContent = message;
  alertBox.classList.add('active');
}

// Toggle loading overlay inside the form
function setLoading(isLoading) {
  loadingOverlay.classList.toggle('active', isLoading);
  loadingOverlay.setAttribute('aria-hidden', String(!isLoading));
  sendBtn.disabled = isLoading;
}

// Validate basic Spotify URL format
function isSpotifyUrl(value) {
  return /^https?:\/\/(open\.)?spotify\.com\/(track|album|playlist)\/[A-Za-z0-9]+/i.test(value.trim());
}

// Escape HTML to prevent XSS when rendering track metadata
function escapeHtml(text) {
  const map = {
    '&': '&' + 'amp;',
    '<': '&' + 'lt;',
    '>': '&' + 'gt;',
    '"': '&' + 'quot;',
    "'": '&' + '#39;'
  };
  return String(text || '').replace(/[&<>"']/g, (ch) => map[ch]);
}

// Fallback SVG cover art if artwork is unavailable
const FALLBACK_COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">' +
    '<rect width="200" height="200" fill="#e5f7ec"/>' +
    '<circle cx="100" cy="100" r="54" fill="#1DB954"/>' +
    '<path d="M78 88c26-8 46-6 64 5M82 106c21-6 38-5 53 4M86 124c16-5 29-4 41 3" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' +
  '</svg>'
)}`;
// Render a single track result card
function renderSingleTrack(track) {
  const cover = track.cover || FALLBACK_COVER;
  downloadSection.innerHTML = `
    <div class="spotidown">
      <img class="cover" src="${escapeHtml(cover)}" alt="${escapeHtml(track.title)}" />
      <div class="center">
        <h3>${escapeHtml(track.title)}</h3>
        <p>${escapeHtml(track.artist)}${track.duration ? ` • ${escapeHtml(track.duration)}` : ''}</p>
      </div>
      <button type="button" class="abutton is-success" id="downloadSingleBtn">
        Download MP3
      </button>
    </div>
  `;

  document.getElementById('downloadSingleBtn').addEventListener('click', () => {
    triggerSingleDownload(track.url || urlInput.value.trim());
  });
}

// Render an album or playlist result with search filter and batch checkboxes
function renderCollection(data) {
  const cover = data.cover || FALLBACK_COVER;
  const tracks = Array.isArray(data.tracks) ? data.tracks : [];

  const rowsHtml = tracks
    .map(
      (track, idx) => `
      <div class="grid-container" data-search="${escapeHtml(`${track.title} ${track.artist}`.toLowerCase())}">
        <input type="checkbox" class="zip-track-select" data-index="${idx}" checked aria-label="Select ${escapeHtml(track.title)}" />
        <div style="min-width:0;">
          <div class="grid-text">${escapeHtml(track.title)}</div>
          <div class="grid-sub">${escapeHtml(track.artist)}${track.duration ? ` • ${escapeHtml(track.duration)}` : ''}</div>
        </div>
        <button type="button" class="abutton is-success track-dl-btn" data-url="${escapeHtml(track.url || '')}">
          MP3
        </button>
      </div>
    `
    )
    .join('');

  downloadSection.innerHTML = `
    <div class="collection-header">
      <img src="${escapeHtml(cover)}" alt="${escapeHtml(data.title)}" />
      <h3>${escapeHtml(data.title)}</h3>
      <p>${escapeHtml(data.owner || data.artist || 'Spotify')} • ${tracks.length} track${tracks.length === 1 ? '' : 's'}</p>
      <button type="button" class="abutton is-success" id="downloadBatchBtn">
        Download Selected (MP3)
      </button>
    </div>
    <input type="search" id="trackSearch" placeholder="Filter tracks in this list..." aria-label="Filter tracks" />
    <div class="track-list" id="trackList">
      ${rowsHtml}
    </div>
  `;

  // Filter visible tracks inside the album or playlist
  const searchEl = document.getElementById('trackSearch');
  const rows = [...document.querySelectorAll('#trackList .grid-container')];
  searchEl.addEventListener('input', () => {
    const q = searchEl.value.trim().toLowerCase();
    rows.forEach((row) => {
      row.style.display = !q || row.dataset.search.includes(q) ? 'grid' : 'none';
    });
  });

  // Bind single-track MP3 buttons inside the list
  document.querySelectorAll('.track-dl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerSingleDownload(btn.dataset.url);
    });
  });

  // Bind batch download button for selected tracks
  document.getElementById('downloadBatchBtn').addEventListener('click', async () => {
    const selectedUrls = [...document.querySelectorAll('.zip-track-select:checked')]
      .map((cb) => tracks[Number(cb.dataset.index)]?.url)
      .filter(Boolean);

    if (!selectedUrls.length) {
      return showAlert('Please select at least one track to download.');
    }

    await triggerBatchDownload(selectedUrls);
  });
}

// Request single track MP3 download from backend
async function triggerSingleDownload(trackUrl) {
  showAlert('');
  setLoading(true);
  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trackUrl })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Official audio version is not available for this track.');
    }
    if (data.downloadUrl) {
      window.location.href = data.downloadUrl;
    }
  } catch (err) {
    showAlert(err.message);
  } finally {
    setLoading(false);
  }
}

// Request batch MP3 download from backend
async function triggerBatchDownload(urls) {
  showAlert('');
  setLoading(true);
  try {
    const res = await fetch('/api/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to prepare batch download.');
    }
    if (data.downloadUrl) {
      window.location.href = data.downloadUrl;
    }
  } catch (err) {
    showAlert(err.message);
  } finally {
    setLoading(false);
  }
}

// Handle form submission to fetch track, album, or playlist info
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = urlInput.value.trim();
  showAlert('');
  downloadSection.innerHTML = '';

  if (!isSpotifyUrl(value)) {
    return showAlert('Please paste a valid Spotify track, album, or playlist URL.');
  }

  setLoading(true);
  try {
    const res = await fetch(`/api/info?url=${encodeURIComponent(value)}`);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || 'Official audio version is not available for this link.');
    }

    if (data.type === 'album' || data.type === 'playlist') {
      renderCollection(data);
    } else {
      renderSingleTrack(data);
    }
  } catch (err) {
    showAlert(err.message);
  } finally {
    setLoading(false);
  }
});

// Paste button handler
pasteBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      urlInput.value = text.trim();
      syncInputButtons();
      showAlert('');
      urlInput.focus();
    }
  } catch {
    showAlert('Clipboard access denied. Please paste the link manually.');
  }
});

// Clear button handler
clearBtn.addEventListener('click', () => {
  urlInput.value = '';
  syncInputButtons();
  showAlert('');
  downloadSection.innerHTML = '';
  urlInput.focus();
});

urlInput.addEventListener('input', syncInputButtons);
syncInputButtons();