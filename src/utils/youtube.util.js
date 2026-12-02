const { AppError } = require('./app-error');

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);

function parseYoutubeUrlCandidate(raw) {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withScheme);
  } catch {
    return null;
  }
}

function extractIdFromParsedUrl(url) {
  const host = url.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) return null;
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] || '';
    return VIDEO_ID_REGEX.test(seg) ? seg : null;
  }
  const vParam = url.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) return vParam;
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
    return VIDEO_ID_REGEX.test(segments[1]) ? segments[1] : null;
  }
  return null;
}

function extractYoutubeVideoId(input) {
  const raw = String(input ?? '').trim();
  if (!raw) {
    throw new AppError('رابط فيديو يوتيوب مطلوب', 400, 'INVALID_YOUTUBE_URL');
  }
  if (VIDEO_ID_REGEX.test(raw)) return raw;

  const parsed = parseYoutubeUrlCandidate(raw);
  const videoId = parsed ? extractIdFromParsedUrl(parsed) : null;
  if (!videoId) {
    throw new AppError('رابط فيديو يوتيوب غير صالح، يرجى إدخال رابط يوتيوب صحيح أو معرّف الفيديو', 400, 'INVALID_YOUTUBE_URL');
  }
  return videoId;
}

function getYoutubeThumbnailUrl(videoId) {
  if (!videoId || !VIDEO_ID_REGEX.test(String(videoId))) return '';
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function buildCourseSlug(title, customSlug = '') {
  const source = String(customSlug || title || '').trim().toLowerCase();
  const ascii = source
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (ascii.length >= 2) return ascii;
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `course-${suffix}`;
}

module.exports = {
  extractYoutubeVideoId,
  getYoutubeThumbnailUrl,
  buildCourseSlug
};
