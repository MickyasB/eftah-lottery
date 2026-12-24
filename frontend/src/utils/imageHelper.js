import { API_BASE_URL } from '../services/api';

const CATEGORY_FALLBACKS = {
  real_estate: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1000&auto=format&fit=crop&q=80',
  vehicles: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1000&auto=format&fit=crop&q=80',
  cash_jackpot: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=1000&auto=format&fit=crop&q=80',
  electronics: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000&auto=format&fit=crop&q=80',
  gold_luxury: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=1000&auto=format&fit=crop&q=80'
};

export function isVideoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.split('?')[0].toLowerCase();
  return (
    clean.endsWith('.mp4') ||
    clean.endsWith('.webm') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.avi') ||
    url.startsWith('data:video/')
  );
}

function normalizeUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let clean = raw.trim();
  if (!clean || clean.startsWith('blob:')) return null;
  if (clean.startsWith('/prizes/')) {
    return clean; // prize photos bundled with the app
  }
  if (clean.startsWith('/uploads/')) {
    clean = `${API_BASE_URL}${clean}`;
  }
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:image/') ||
    clean.startsWith('data:video/') ||
    clean.startsWith('/uploads/')
  ) {
    return clean;
  }
  return null;
}

export function getMediaList(lottery) {
  if (!lottery) return [];
  const rawList = [];
  if (lottery.image_url && typeof lottery.image_url === 'string') {
    rawList.push(lottery.image_url);
  }
  try {
    let parsed = [];
    if (Array.isArray(lottery.media_urls)) {
      parsed = lottery.media_urls;
    } else if (typeof lottery.media_urls === 'string' && lottery.media_urls.trim().startsWith('[')) {
      parsed = JSON.parse(lottery.media_urls);
    }
    if (Array.isArray(parsed)) rawList.push(...parsed);
  } catch { /* noop */ }

  const seen = new Set();
  const normalized = [];
  for (const item of rawList) {
    const u = normalizeUrl(item);
    if (u && !seen.has(u)) {
      seen.add(u);
      normalized.push(u);
    }
  }
  return normalized;
}

export function getCoverImage(lottery) {
  const fallback = CATEGORY_FALLBACKS[lottery?.category] || CATEGORY_FALLBACKS.cash_jackpot;
  if (!lottery) return fallback;

  const media = getMediaList(lottery);
  const firstImage = media.find(u => !isVideoUrl(u));
  return firstImage || fallback;
}
