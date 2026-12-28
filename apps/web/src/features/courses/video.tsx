// A YouTube video in a text. Nothing is asked of YouTube until someone presses Play
// (docs/specs/010-teach-and-weeks/research.md R11, ADR 0025). This is the only place in the site that
// shows a page of another site, and the security rules allow only this one.
import { isVideo, videoPage, videoPlayer, type VideoAttrs } from '@hs-ssom/shared';
import { useEffect, useRef, useState } from 'react';

const NOTICE = 'Playing connects you to YouTube.';

export function Video({ id, title, start }: VideoAttrs) {
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLIFrameElement>(null);
  // The button that was pressed is gone, so the keyboard goes on in the player.
  useEffect(() => {
    if (playing) player.current?.focus();
  }, [playing]);

  // The text was checked before. The address is made only from an ID that is one.
  if (!isVideo({ id, title, start })) return null;
  return (
    <figure className="text-video" data-video={id} data-title={title} data-start={start}>
      {playing ? (
        // YouTube plays only for a site that says which it is. This tells it the site's address
        // and not the page's, and only this frame does.
        <iframe
          ref={player}
          src={videoPlayer(id, start)}
          title={title}
          referrerPolicy="strict-origin"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button
          type="button"
          className="video-cover"
          // All that can be read on it, so that it can also be pressed by voice.
          aria-label={`Play video: ${title}. ${NOTICE}`}
          onClick={() => setPlaying(true)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
          <span>{title}</span> <small>{NOTICE}</small>
        </button>
      )}
      <figcaption>
        {title} ·{' '}
        <a href={videoPage(id, start)} target="_blank" rel="noopener noreferrer">
          Watch on YouTube
        </a>
      </figcaption>
    </figure>
  );
}
