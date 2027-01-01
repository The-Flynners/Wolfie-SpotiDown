/**
 * Wolfie-SpotiDown — Strict Official Audio Matcher
 * Accepts only verified official audio releases matching title, artist, and duration.
 */

const BLOCKED_KEYWORDS = [
  'cover',
  'remix',
  'live',
  'slowed',
  'reverb',
  'sped up',
  'nightcore',
  'karaoke',
  'instrumental',
  '8d audio',
  'mashup',
  'parody',
  'tiktok version',
  'reaction',
  'tutorial',
  'piano version',
  'acoustic cover'
];

const OFFICIAL_TITLE_RE = /\bofficial\s*(?:audio|music\s*video|video|lyric\s*video)\b/i;

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value) {
  return normalizeText(value)
    .split(' ')
    .filter((word) => word.length > 1);
}

/**
 * Score a candidate result against the target Spotify track metadata.
 * Returns null if the candidate fails strict official checks.
 * @param {object} target - { title, artist, durationSec }
 * @param {object} candidate - Search result item from wolfie-core
 */
function scoreCandidate(target, candidate) {
  const titleRaw = String(candidate.title || '');
  const authorRaw = String(candidate.author?.name || '');
  const combinedLower = `${titleRaw} ${authorRaw}`.toLowerCase();
  const targetTitleLower = String(target.title || '').toLowerCase();

  // Reject unofficial keywords unless explicitly part of the original Spotify title
  for (const word of BLOCKED_KEYWORDS) {
    if (combinedLower.includes(word) && !targetTitleLower.includes(word)) {
      return null;
    }
  }

  const primaryArtist = String(target.artist || '').split(',')[0].trim();
  const normArtist = normalizeText(primaryArtist);
  const normAuthor = normalizeText(authorRaw);
  const normTitle = normalizeText(titleRaw);

  // Hard check: primary artist must appear in channel name or video title
  const hasArtist =
    Boolean(normArtist) && (normAuthor.includes(normArtist) || normTitle.includes(normArtist));
  if (!hasArtist) {
    return null;
  }

  // Must come from an official channel (- Topic, VEVO, or channel matching the artist name)
  const isTopic = /\s*-\s*topic$/i.test(authorRaw);
  const isVevo = /vevo/i.test(authorRaw);
  const isArtistChannel = Boolean(normArtist) && normAuthor.includes(normArtist);
  const isOfficialTitle = OFFICIAL_TITLE_RE.test(titleRaw);

  if (!isTopic && !isVevo && !isArtistChannel) {
    return null;
  }

  // Strict duration check when both durations are known (±8 seconds tolerance)
  const targetDur = Number(target.durationSec || 0);
  const candDur = Number(candidate.durationSec || 0);
  if (targetDur > 0 && candDur > 0) {
    const diff = Math.abs(targetDur - candDur);
    if (diff > 8) return null;
  }

  // Title token overlap check
  const targetTokens = tokenize(target.title);
  if (targetTokens.length) {
    const hits = targetTokens.filter((t) => normTitle.includes(t)).length;
    if (hits / targetTokens.length < 0.6) return null;
  }

  // Compute ranking score (prefer Topic / VEVO / Artist channel with closest duration)
  let score = 0;
  if (isTopic) score += 50;
  else if (isVevo) score += 40;
  else if (isArtistChannel) score += 30;

  if (/official\s*audio/i.test(titleRaw)) score += 25;
  else if (isOfficialTitle) score += 10;

  if (targetDur > 0 && candDur > 0) {
    score += Math.max(0, 20 - Math.abs(targetDur - candDur) * 2);
  }

  if (isArtistChannel) {
    score += 20;
  }

  return score;
}

/**
 * Find the single best strict-official audio candidate.
 * Throws a neutral user-facing error if no official version is verified.
 * @param {object} target - { title, artist, durationSec }
 * @param {Array<object>} candidates
 */
export function matchStrictOfficial(target, candidates = []) {
  let bestItem = null;
  let bestScore = -1;

  for (const item of candidates) {
    const score = scoreCandidate(target, item);
    if (score !== null && score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  if (!bestItem) {
    throw new Error('Official audio version is not available for this track.');
  }

  return bestItem;
}