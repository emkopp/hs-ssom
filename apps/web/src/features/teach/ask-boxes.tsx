// What the editor asks for under its toolbar: a link's address, a picture, or a video. They are
// not forms, because the editor is already inside one.
import {
  ALT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  videoOf,
  type PictureAttrs,
  type VideoAttrs,
} from '@hs-ssom/shared';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ApiError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { faultOf, PICTURE_TYPES, redraw } from './redraw.ts';
import { storable } from './tables.ts';

interface BoxProps {
  action: string;
  onApply: () => void;
  onCancel: () => void;
  children: ReactNode;
}

function Box({ action, onApply, onCancel, children }: BoxProps) {
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') onCancel();
    const target = event.target as HTMLElement;
    // On a button, or to choose a file, Enter does what it always does.
    if (event.key === 'Enter' && target.matches('input:not([type="file"])')) {
      event.preventDefault();
      onApply();
    }
  }
  return (
    <div className="text-ask" onKeyDown={onKeyDown}>
      {children}
      <button type="button" onClick={onApply}>
        {action}
      </button>
      <button type="button" className="button-quiet" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export function LinkBox(props: { onAdd: (address: string) => void; onCancel: () => void }) {
  const [address, setAddress] = useState('');
  return (
    <Box action="Add link" onApply={() => props.onAdd(address.trim())} onCancel={props.onCancel}>
      <label>
        Link address
        <input
          autoFocus
          value={address}
          placeholder="example.com"
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
    </Box>
  );
}

/** Sends a picture to storage, and gives its ID and a link to show it. */
export type SendPicture = (file: Blob) => Promise<{ id: string; viewUrl: string }>;

interface PictureBoxProps {
  send: SendPicture;
  onAdd: (picture: PictureAttrs, link: string) => void;
  onCancel: () => void;
}

export function PictureBox({ send, onAdd, onCancel }: PictureBoxProps) {
  const chooser = useRef<HTMLInputElement>(null);
  const [alt, setAlt] = useState('');
  const [isDecoration, setIsDecoration] = useState(false);
  const [sending, setSending] = useState(false);
  const [fault, setFault] = useState<string>();
  /** Not any more once the box is closed, and then a picture on its way is not added. */
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  async function add() {
    if (sending) return;
    const chosen = chooser.current?.files?.[0];
    const described = isDecoration ? '' : storable(alt).trim();
    const wrong =
      faultOf(chosen) ??
      (described || isDecoration
        ? undefined
        : 'Describe the picture, or mark it as only decoration.');
    setFault(wrong);
    if (wrong || !chosen) return;

    setSending(true);
    const result = await prepareAndSend(chosen, send);
    if (!isOpen.current) return;
    setSending(false);
    if (typeof result === 'string') setFault(result);
    else onAdd({ ...result.picture, alt: described }, result.viewUrl);
  }

  return (
    <Box action="Add picture" onApply={() => void add()} onCancel={onCancel}>
      <label>
        Picture
        <input ref={chooser} autoFocus type="file" accept={PICTURE_TYPES.join()} />
      </label>
      <label>
        Describe it for people who cannot see it
        <input maxLength={ALT_MAX_LENGTH} value={alt} onChange={(e) => setAlt(e.target.value)} />
      </label>
      <label className="text-ask-check">
        <input
          type="checkbox"
          checked={isDecoration}
          onChange={(e) => setIsDecoration(e.target.checked)}
        />
        Only decoration
      </label>
      <p className="muted">JPEG, PNG, or WebP, up to 10 MB. Location details are removed.</p>
      {sending && <p role="status">Uploading…</p>}
      {fault && <p role="alert">{fault}</p>}
    </Box>
  );
}

const UNREADABLE = 'This picture could not be read. Try a JPEG or PNG.';

/** The picture as it was sent, or what to say went wrong. */
async function prepareAndSend(chosen: File, send: SendPicture) {
  const drawn = await redraw(chosen).catch(() => undefined);
  if (!drawn) return UNREADABLE;
  try {
    const { id, viewUrl } = await send(drawn.file);
    return { picture: { id, width: drawn.width, height: drawn.height }, viewUrl };
  } catch (error) {
    if (error instanceof ApiError && error.code === 'not_accepted') return UNREADABLE;
    return `The file was not added. Try again.${error instanceof Error ? referenceOf(error) : ''}`;
  }
}

export function VideoBox(props: { onAdd: (video: VideoAttrs) => void; onCancel: () => void }) {
  const [address, setAddress] = useState('');
  const [title, setTitle] = useState('');
  const [fault, setFault] = useState<string>();

  function add() {
    const video = videoOf(address);
    const named = storable(title).trim();
    if (!video) setFault('This is not the address of a YouTube video.');
    else if (!named) setFault('Write a title.');
    else props.onAdd({ id: video.id, title: named, start: video.start });
  }

  return (
    <Box action="Add video" onApply={add} onCancel={props.onCancel}>
      <label>
        YouTube address
        <input
          autoFocus
          value={address}
          placeholder="https://www.youtube.com/watch?v=…"
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
      <label>
        Video title
        <input
          maxLength={TITLE_MAX_LENGTH}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {fault && <p role="alert">{fault}</p>}
    </Box>
  );
}
