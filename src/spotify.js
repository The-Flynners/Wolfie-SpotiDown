/**
 * Wolfie-SpotiDown — Spotify URL Parser & Metadata Resolver
 * Zero-dependency metadata fetcher using Node.js native fetch.
 */

const SPOTIFY_URL_REGEX =
  /^https?:\/\/(?:open\.)?spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist)\/([A-Za-z0-9]+)/i;

/**
 * Parse a Spotify URL into its resource type and ID.
 * @param {string} rawUrl
 * @returns {{ type: 'track'|'album'|'playlist', id: string, url: string } | null}
 */
export function parseSpotifyUrl(rawUrl) {
  const match = String(rawUrl || '').trim().match(SPOTIFY_URL_REGEX);
  if (!match) return null;
  const type = match[1].toLowerCase();
  const id = match[2];
  return {
    type,
    id,
    url: `https://open.spotify.com/${type}/${id}`
  };
}

/**
 * Convert milliseconds to a readable mm:ss or h:mm:ss string.
 * @param {number} ms
 * @returns {string}
 */
export function formatMs(ms) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Extract embedded JSON state from Spotify's public embed page.
 * @param {'track'|'album'|'playlist'} type
 * @param {string} id
 */
async function fetchEmbedEntity(type, id) {
  const embedUrl = `https://open.spotify.com/embed/${type}/${id}`;
  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to load Spotify ${type} metadata (${res.status}).`);
  }

  const html = await res.text();
  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  );

  if (!nextDataMatch) {
    throw new Error('Could not parse Spotify metadata page.');
  }

  const parsed = JSON.parse(nextDataMatch[1]);
  const entity = parsed?.props?.pageProps?.state?.data?.entity;
  if (!entity) {
    throw new Error('Spotify resource metadata is unavailable.');
  }
  return entity;
}

/**
 * Fetch metadata for a Spotify track, album, or playlist URL.
 * @param {string} rawUrl
 */
export async function getSpotifyInfo(rawUrl) {
  const parsed = parseSpotifyUrl(rawUrl);
  if (!parsed) {
    throw new Error('Please paste a valid Spotify track, album, or playlist URL.');
  }

  const entity = await fetchEmbedEntity(parsed.type, parsed.id);

  // Single track
  if (parsed.type === 'track') {
    const artist = Array.isArray(entity.artists) && entity.artists.length
      ? entity.artists.map((a) => a.name).join(', ')
      : entity.subtitle || 'Unknown Artist';

    const cover =
      entity.visualIdentity?.image?.at(-1)?.url ||
      entity.coverArt?.sources?.at(-1)?.url ||
      '';

    const durationMs = Number(entity.duration || 0);

    return {
      type: 'track',
      id: parsed.id,
      url: parsed.url,
      title: entity.name || entity.title || 'Untitled Track',
      artist,
      durationSec: Math.round(durationMs / 1000),
      duration: durationMs ? formatMs(durationMs) : '',
      cover,
      previewUrl: entity.audioPreview?.url || ''
    };
  }

  // Album or playlist
  const rawTracks = Array.isArray(entity.trackList) ? entity.trackList : [];
  const tracks = rawTracks.map((item) => {
    const durationMs = Number(item.duration || 0);
    const trackId = String(item.uri || '').split(':').pop() || '';
    return {
      id: trackId,
      url: trackId ? `https://open.spotify.com/track/${trackId}` : '',
      title: item.title || 'Untitled Track',
      artist: item.subtitle || 'Unknown Artist',
      durationSec: Math.round(durationMs / 1000),
      duration: durationMs ? formatMs(durationMs) : ''
    };
  });

  const cover =
    entity.visualIdentity?.image?.at(-1)?.url ||
    entity.coverArt?.sources?.at(-1)?.url ||
    '';

  return {
    type: parsed.type,
    id: parsed.id,
    url: parsed.url,
    title: entity.name || entity.title || `Spotify ${parsed.type}`,
    owner: entity.subtitle || entity.owner?.name || 'Spotify',
    cover,
    tracks
  };
}