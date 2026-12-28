// A picture in a text. The service gives a link to it that works for five minutes
// (docs/specs/010-teach-and-weeks/research.md R10).
import type { PictureAttrs, PictureLinks } from '@hs-ssom/shared';
import { createContext, useContext, useRef, useState } from 'react';
import { isStorageAddress } from './api.ts';

interface Links {
  links: PictureLinks;
  /** Asks for new links, because one no longer works. */
  askAgain?: (() => void) | undefined;
}

/** Given by the page around the text, so that the text itself holds no addresses. */
export const Pictures = createContext<Links>({ links: {} });

export function Picture({ id, alt, width, height }: PictureAttrs) {
  const { links, askAgain } = useContext(Pictures);
  const now = links[id];
  // Asking for a page again gives new links to the same pictures. The first is kept while it
  // works, so that the browser does not fetch a picture it already shows.
  const first = useRef(now);
  const [failed, setFailed] = useState(false);
  const link = failed ? now : first.current;

  function onError() {
    if (failed) return;
    setFailed(true);
    if (now === first.current) askAgain?.();
  }

  return (
    <figure className="text-picture">
      {/* Its size keeps the place free while it loads. */}
      <img
        src={link && isStorageAddress(link) ? link : undefined}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        onError={onError}
      />
    </figure>
  );
}
