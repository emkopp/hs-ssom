// YouTube videos in course texts (docs/specs/010-teach-and-weeks/research.md R11, FR-028). Only
// which video it is and where it starts is kept. Every address is made here, from those two.

/** A day, which is longer than any video. */
export const VIDEO_MAX_START = 24 * 60 * 60;

const ID = /^[A-Za-z0-9_-]{11}$/;
export const isVideoId = (id: unknown): id is string => typeof id === 'string' && ID.test(id);

/** "90", "90s", "1m30s", or "1h2m3s", as YouTube writes a place in a video. */
function secondsOf(time: string | undefined): number {
  const parts = /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,5})s?)?$/.exec(time ?? '');
  const [hours = 0, minutes = 0, seconds = 0] = (parts?.slice(1) ?? []).map((one) =>
    Number(one ?? 0),
  );
  const total = hours * 3600 + minutes * 60 + seconds;
  return total <= VIDEO_MAX_START ? total : 0;
}

// Only these three names, with nothing before them but "www", "m", or "music".
const ADDRESS =
  /^(?:https?:\/\/)?(?:(?:www|m|music)\.)?(youtu\.be|youtube\.com|youtube-nocookie\.com)\/([^\s?#]*)(?:\?([^\s#]*))?(?:#\S*)?$/i;

/** The video that any of YouTube's usual addresses names, or nothing. */
export function videoOf(address: string): { id: string; start: number } | undefined {
  const [, name = '', place = '', query = ''] = ADDRESS.exec(address.trim()) ?? [];
  const site = name.toLowerCase();
  const path = place.replace(/\/$/, '');
  const asked = (wanted: string) =>
    query
      .split('&')
      .find((one) => one.startsWith(`${wanted}=`))
      ?.slice(wanted.length + 1);
  const id =
    site === 'youtu.be'
      ? path
      : site === 'youtube.com' && path === 'watch'
        ? asked('v')
        : /^(?:shorts|live|embed)\/([^/]+)$/.exec(path)?.[1];
  return isVideoId(id) ? { id, start: secondsOf(asked('t') ?? asked('start')) } : undefined;
}

/** Where the video is on YouTube's own site. */
export const videoPage = (id: string, start: number) =>
  `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${start}s` : ''}`;

/** YouTube's player that keeps less about who watches. It starts by itself, after Play. */
export const videoPlayer = (id: string, start: number) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1${start > 0 ? `&start=${start}` : ''}`;
