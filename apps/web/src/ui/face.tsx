// The circle that stands for a person: their picture, or the initials until it has loaded and
// whenever it cannot be (docs/specs/023-account-and-navigation/contracts/screens.md
// "Part 2: The Picture"). It is given plain values and knows nothing of how they are read.
import { useRef, useState, type Ref } from 'react';

/** Which picture an address is of: all but the part that is signed anew each time. */
const whose = (url: string) => url.split('?')[0];

export interface Picture {
  url: string | undefined;
  /** What is on the screen: the last picture that loaded. It stays until the next has. */
  shown: string | undefined;
  /** A second link did not work either. */
  failed: boolean;
  onLoad: (url: string) => void;
  onError: (url: string) => void;
}

/** "renew" asks for a new link. It is called once, by itself, when a link does not work. */
export function usePicture(url: string | undefined, renew: () => void): Picture {
  const [loaded, setLoaded] = useState<string>();
  const [broken, setBroken] = useState<string>();
  const first = useRef<string>(undefined);
  // Nothing of one picture is left for the next one, or for another person.
  if (loaded && (!url || whose(url) !== whose(loaded))) setLoaded(undefined);
  return {
    url,
    shown: url && loaded && whose(url) === whose(loaded) ? loaded : undefined,
    failed: url !== undefined && broken === url,
    onLoad(now) {
      first.current = undefined;
      setBroken(undefined);
      setLoaded(now);
    },
    onError(now) {
      if (now === loaded) setLoaded(undefined);
      if (first.current === undefined || whose(first.current!) !== whose(now)) {
        first.current = now;
        renew();
      } else if (first.current !== now) setBroken(now);
    },
  };
}

export function Face(props: {
  letters: string;
  picture?: Picture | undefined;
  size?: 'large' | 'page';
  /** Empty where the person's name stands with it. */
  alt?: string;
  /** A new picture that is not saved yet. It is shown instead of everything else. */
  preview?: Ref<HTMLCanvasElement> | undefined;
}) {
  const { letters, picture, size, alt = '', preview } = props;
  const shown = picture?.shown;
  // The one on the screen, and the one that is loading.
  const sources = [...new Set([shown, picture?.url])].filter((one) => one !== undefined);
  return (
    <span className={size ? `face face-${size}` : 'face'}>
      {preview ? (
        <canvas ref={preview} width={256} height={256} role="img" aria-label="Your new picture" />
      ) : (
        !shown && (
          <span aria-hidden="true">
            {letters || (
              <svg viewBox="0 0 24 24">
                <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5Z" />
              </svg>
            )}
          </span>
        )
      )}
      {sources.map((source) => (
        <img
          key={source}
          src={source}
          alt={source === shown ? alt : ''}
          className={source === shown && !preview ? undefined : 'face-next'}
          onLoad={() => picture!.onLoad(source)}
          onError={() => picture!.onError(source)}
        />
      ))}
    </span>
  );
}
