const form = document.getElementById('spotifyForm');
const urlInput = document.getElementById('url');
const pasteBtn = document.getElementById('pasteBtn');
const clearBtn = document.getElementById('clearBtn');
const sendBtn = document.getElementById('sendBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const alertBox = document.getElementById('alert');
const downloadSection = document.getElementById('download-section');

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text || '');
  return div.innerHTML;
}

function showAlert(message) {
  alertBox.textContent = message;
  alertBox.classList.add('active');
}

function hideAlert() {
  alertBox.textContent = '';
  alertBox.classList.remove('active');
}

function setLoading(isLoading) {
  loadingOverlay.classList.toggle('active', isLoading);
  sendBtn.disabled = isLoading;
}

function updatePasteClear() {
  const hasVal = urlInput.value.trim().length > 0;
  pasteBtn.style.display = hasVal ? 'none' : 'flex';
  clearBtn.style.display = hasVal ? 'flex' : 'none';
  if (hasVal) hideAlert();
}

pasteBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      urlInput.value = text.trim();
      updatePasteClear();
    } else {
      showAlert('Clipboard is empty.');
    }
  } catch {
    showAlert('Unable to read clipboard. Please paste manually.');
  }
});

clearBtn.addEventListener('click', () => {
  urlInput.value = '';
  updatePasteClear();
  urlInput.focus();
});

urlInput.addEventListener('input', updatePasteClear);

const FALLBACK_COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">' +
    '<rect width="200" height="200" fill="#e5f7ec"/>' +
    '<circle cx="100" cy="100" r="54" fill="#1DB954"/>' +
    '<path d="M78 88c26-8 46-6 64 5M82 106c21-6 38-5 53 4M86 124c16-5 29-4 41 3" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' +
    '</svg>'
)}`;

async function triggerTrackDownload(trackUrl, format, btn) {
  hideAlert();
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = `Preparing ${format.toUpperCase()}...`;

  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trackUrl, format, quality: '320K' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to prepare audio file.');

    const a = document.createElement('a');
    a.href = data.downloadUrl;
    a.download = data.fileName || '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    showAlert(err.message || 'Official audio version is not available for this track.');
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

function renderSingleTrack(track) {
  const cover = track.cover || FALLBACK_COVER;
  const coverDlUrl = track.cover
    ? `/api/cover?url=${encodeURIComponent(track.cover)}&title=${encodeURIComponent(track.title)}`
    : '';

  downloadSection.innerHTML = `
    <div class="track-result-card">
      <img class="track-result-cover" src="${escapeHtml(cover)}" alt="${escapeHtml(track.title)}" />
      <h3 class="track-result-title">${escapeHtml(track.title)}</h3>
      <p class="track-result-artist">${escapeHtml(track.artist)}${track.duration ? ` • ${escapeHtml(track.duration)}` : ''}</p>
      <div class="track-actions-stack">
        <button type="button" class="abutton is-success" id="btnDownloadM4a">Download M4A (Original Quality)</button>
        <button type="button" class="abutton is-success" id="btnDownloadMp3">Download MP3 (320Kbps)</button>
        ${coverDlUrl ? `<a class="abutton is-outline" href="${escapeHtml(coverDlUrl)}" download>Download Cover [HD]</a>` : ''}
        <button type="button" class="abutton is-outline" id="btnAnother">Download Another Song</button>
      </div>
    </div>
  `;

  document.getElementById('btnDownloadM4a').addEventListener('click', (e) => {
    triggerTrackDownload(track.url, 'm4a', e.currentTarget);
  });

  document.getElementById('btnDownloadMp3').addEventListener('click', (e) => {
    triggerTrackDownload(track.url, 'mp3', e.currentTarget);
  });

  document.getElementById('btnAnother').addEventListener('click', () => {
    downloadSection.innerHTML = '';
    urlInput.value = '';
    updatePasteClear();
    urlInput.focus();
  });

  downloadSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCollection(info) {
  const cover = info.cover || FALLBACK_COVER;
  const rows = (info.tracks || [])
    .map(
      (t, idx) => `
      <div class="grid-container" data-search="${escapeHtml((t.title + ' ' + t.artist).toLowerCase())}">
        <input type="checkbox" class="zip-track-select" data-url="${escapeHtml(t.url)}" aria-label="Select ${escapeHtml(t.title)}" />
        <div style="min-width:0">
          <div class="grid-text">${idx + 1}. ${escapeHtml(t.title)}</div>
          <div class="grid-sub">${escapeHtml(t.artist)}${t.duration ? ` • ${escapeHtml(t.duration)}` : ''}</div>
        </div>
        <button type="button" class="abutton is-success btn-row-dl" data-url="${escapeHtml(t.url)}">M4A</button>
      </div>`
    )
    .join('');

  downloadSection.innerHTML = `
    <div class="collection-header">
      <img src="${escapeHtml(cover)}" alt="${escapeHtml(info.title)}" />
      <h3>${escapeHtml(info.title)}</h3>
      <p>${escapeHtml(info.owner || 'Spotify')} • ${info.tracks.length} tracks</p>
      <button type="button" class="abutton is-success" id="download-full-album">Download Selected / First 10 as ZIP (M4A)</button>
    </div>
    <input type="search" id="trackSearch" placeholder="Filter songs in this list..." aria-label="Filter songs" />
    <div class="track-list">${rows}</div>
  `;

  downloadSection.querySelectorAll('.btn-row-dl').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerTrackDownload(btn.dataset.url, 'm4a', btn);
    });
  });

  const searchInput = document.getElementById('trackSearch');
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.toLowerCase().trim();
    downloadSection.querySelectorAll('.grid-container').forEach((row) => {
      row.style.display = !q || row.dataset.search.includes(q) ? '' : 'none';
    });
  });

  const zipBtn = document.getElementById('download-full-album');
  zipBtn.addEventListener('click', async () => {
    const checked = [...downloadSection.querySelectorAll('.zip-track-select:checked')].map((el) => el.dataset.url);
    const targets = checked.length
      ? checked
      : [...downloadSection.querySelectorAll('.zip-track-select')].slice(0, 10).map((el) => el.dataset.url);

    if (!targets.length) return showAlert('No tracks available to download.');

    hideAlert();
    zipBtn.disabled = true;
    const orig = zipBtn.textContent;
    zipBtn.textContent = `Packing ${targets.length} track(s) into ZIP...`;

    try {
      const res = await fetch('/api/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: targets, format: 'm4a', quality: '320K' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create ZIP archive.');

      const a = document.createElement('a');
      a.href = data.downloadUrl;
      a.download = data.fileName || 'Wolfie-SpotiDown_Tracks.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showAlert(err.message || 'Failed to create ZIP archive.');
    } finally {
      zipBtn.disabled = false;
      zipBtn.textContent = orig;
    }
  });

  downloadSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const targetUrl = urlInput.value.trim();
  if (!targetUrl) return showAlert('Please paste a valid Spotify URL.');

  hideAlert();
  setLoading(true);
  downloadSection.innerHTML = '';

  try {
    const res = await fetch(`/api/info?url=${encodeURIComponent(targetUrl)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to fetch Spotify metadata.');

    if (data.type === 'track') {
      renderSingleTrack(data);
    } else {
      renderCollection(data);
    }
  } catch (err) {
    showAlert(err.message || 'Something went wrong. Please try again.');
  } finally {
    setLoading(false);
  }
});

// Auto-close other FAQ items when one is opened
document.querySelectorAll('.faq-section details.card').forEach((item) => {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    document.querySelectorAll('.faq-section details.card').forEach((other) => {
      if (other !== item) other.open = false;
    });
  });
});
