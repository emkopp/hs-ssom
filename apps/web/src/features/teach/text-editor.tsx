// The editor for written texts: Quill, with only what a stored text may hold (ADR 0022,
// docs/specs/010-teach-and-weeks/research.md R6). It is loaded only when someone writes. Its style
// file ships with the site, because the Content Security Policy blocks styles added to the
// page.
import {
  MAX_PICTURES,
  isLinkAddress,
  picturesIn,
  type PictureAttrs,
  type PictureLinks,
  type TextBody,
} from '@hs-ssom/shared';
import Quill, { Delta } from 'quill/core';
import { useEffect, useRef, useState } from 'react';
import { LinkBox, PictureBox, VideoBox, type SendPicture } from './ask-boxes.tsx';
import {
  addPicture,
  addVideo,
  formatLines,
  keepLinesAround,
  meetBlock,
  moveItems,
  toggleLink,
} from './commands.ts';
import { FORMATS, pasteMatchers } from './editor-formats.ts';
import { showPicturesWith } from './media-blocks.tsx';
import { keepCursorInBlocks } from './table-block.ts';
import { fromEditorOps, toEditorOps } from './text.ts';
import { Toolbar, type Asked, type Formats } from './toolbar.tsx';
import '../courses/courses.css';
import './teach.css';

interface Props {
  /** What the text is, for someone who cannot see it. */
  name: string;
  initial: TextBody;
  /** Links to the pictures it holds, and how to get new ones when those have run out. */
  pictures: PictureLinks;
  askAgain?: (() => void) | undefined;
  sendPicture: SendPicture;
  /** Starts with the keyboard in the text. */
  focused?: boolean;
  /** Called with the text as it would be stored: once at the start, and after every change. */
  onChange: (body: TextBody) => void;
}

/** "example.com" is taken to mean a web address. Others are left to be refused. */
const withScheme = (address: string) =>
  /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`;

type Range = { index: number; length: number };

const NOT_PASTED = 'Pictures cannot be pasted. Use the Picture button.';
const FULL = `A text can hold at most ${MAX_PICTURES} pictures.`;
/** Files that are pictures, also of kinds that cannot be added. */
const PICTURE_FILES = [
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'tiff',
  'heic',
  'heif',
  'avif',
  'svg+xml',
];

/** Keys that work otherwise than Quill has them, by Quill's names where it has any. */
function bindingsOf(quill: () => Quill, askForLink: () => void) {
  const atStart = { collapsed: true, offset: 0, shiftKey: null };
  const move = (by: 1 | -1) => ({
    key: 'Tab',
    shiftKey: by === -1,
    format: ['list'],
    // Where nothing can move, Tab leaves the editor.
    handler: (_: Range, { collapsed, offset }: { collapsed: boolean; offset: number }) =>
      (collapsed && offset !== 0) || !moveItems(quill(), by),
  });
  return {
    // Quill would type a tab character, and the keyboard could not leave the editor. In a
    // list, Tab at the start of a line still moves the item in.
    tab: null,
    'remove tab': null,
    indent: move(1),
    outdent: move(-1),
    link: { key: 'k', shortKey: true, handler: () => toggleLink(quill(), askForLink) },
    'soft break': {
      key: 'Enter',
      shiftKey: true,
      handler({ index, length }: Range) {
        quill().deleteText(index, length, 'user');
        quill().insertEmbed(index, 'softbreak', 'line', 'user');
        quill().setSelection(index + 1, 0, 'silent');
        return false;
      },
    },
    'box empty enter': {
      key: 'Enter',
      collapsed: true,
      empty: true,
      format: { box: true, list: false },
      handler: () => formatLines(quill(), { box: false }),
    },
    'block before': {
      ...atStart,
      key: 'Backspace',
      handler: () => meetBlock(quill(), 'before', true),
    },
    'block after': {
      key: 'Delete',
      collapsed: true,
      handler: () => meetBlock(quill(), 'after', true),
    },
    'embed left': {
      ...atStart,
      key: 'ArrowLeft',
      shiftKey: false,
      handler: () => meetBlock(quill(), 'before', false),
    },
    'embed right': {
      key: 'ArrowRight',
      collapsed: true,
      handler: () => meetBlock(quill(), 'after', false),
    },
  };
}

export default function TextEditor(props: Props) {
  const { name, initial, pictures, askAgain, sendPicture, focused = false, onChange } = props;
  const holder = useRef<HTMLDivElement>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  const start = useRef({ name, initial, focused });
  const [editor, setEditor] = useState<Quill>();
  const [formats, setFormats] = useState<Formats>({});
  const [asked, setAsked] = useState<Asked>();
  const [notice, setNotice] = useState<string>();
  /** Every picture that was in the text while it was written, and those in it now. */
  const seen = useRef(new Map<string, PictureAttrs>());
  const present = useRef<PictureAttrs[]>([]);

  useEffect(() => showPicturesWith(pictures, askAgain), [pictures, askAgain]);

  /** Has the toolbar show the formats at the cursor. */
  function look(quill: Quill) {
    const range = quill.getSelection();
    if (!range) return;
    const next = quill.getFormat(range);
    setFormats((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }

  function ask(what: Asked) {
    const isFull = what === 'picture' && present.current.length >= MAX_PICTURES;
    setNotice(isFull ? FULL : undefined);
    setAsked(isFull ? undefined : what);
  }

  useEffect(() => {
    const place = holder.current!;
    const field = document.createElement('div');
    place.append(field);
    const refuse = () => setNotice(NOT_PASTED);
    const cut = (id: string) =>
      present.current.some((one) => one.id === id) ? undefined : seen.current.get(id);

    const quill: Quill = new Quill(field, {
      formats: FORMATS,
      modules: {
        keyboard: {
          bindings: bindingsOf(
            () => quill,
            () => setAsked('link'),
          ),
        },
        clipboard: { matchers: pasteMatchers({ cut, refuse }) },
        // No files can be pasted or dropped in.
        uploader: { mimetypes: PICTURE_FILES.map((kind) => `image/${kind}`), handler: refuse },
      },
    });
    keepCursorInBlocks(quill);
    const { root } = quill;
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    root.setAttribute('aria-label', start.current.name);
    // The same look as on the page.
    root.classList.add('text-body');
    quill.setContents(new Delta(toEditorOps(start.current.initial) as Delta['ops']), 'silent');
    quill.history.clear();
    if (start.current.focused) quill.focus();

    const report = () => {
      const body = fromEditorOps(quill.getContents().ops);
      present.current = picturesIn(body);
      for (const one of present.current) seen.current.set(one.id, one);
      changed.current(body);
    };
    report();
    const onText = () => {
      keepLinesAround(quill);
      report();
    };
    const onAny = () => look(quill);
    // What was said about the last thing pasted is over with the next key.
    const onKey = () => setNotice(undefined);
    root.addEventListener('keydown', onKey);
    quill.on('text-change', onText);
    quill.on('editor-change', onAny);
    setEditor(quill);

    return () => {
      quill.off('text-change', onText);
      quill.off('editor-change', onAny);
      setEditor(undefined);
      place.replaceChildren();
    };
  }, []);

  function applyLink(words: string) {
    const href = withScheme(words);
    if (!editor || !isLinkAddress(href)) return;
    // "true" brings back the place that was selected before the address box took over.
    const { index, length } = editor.getSelection(true);
    if (length > 0) {
      editor.format('link', href, 'user');
    } else {
      // With nothing selected, the address is also the link's words.
      editor.insertText(index, words, 'link', href, 'user');
      editor.setSelection(index + words.length, 0, 'user');
    }
    closeBox();
  }

  function closeBox() {
    setAsked(undefined);
    editor?.focus();
  }

  return (
    <div className="text-editor">
      {editor && <Toolbar quill={editor} formats={formats} ask={ask} onUsed={() => look(editor)} />}
      {notice && (
        <p role="alert" className="text-notice">
          {notice}
        </p>
      )}
      {asked === 'link' && <LinkBox onAdd={applyLink} onCancel={closeBox} />}
      {asked === 'picture' && (
        <PictureBox
          send={sendPicture}
          onCancel={closeBox}
          onAdd={(picture, link) => {
            showPicturesWith({ [picture.id]: link });
            setAsked(undefined);
            if (editor) addPicture(editor, picture);
          }}
        />
      )}
      {asked === 'video' && (
        <VideoBox
          onCancel={closeBox}
          onAdd={(video) => {
            setAsked(undefined);
            if (editor) addVideo(editor, video);
          }}
        />
      )}
      <div ref={holder} className="text-field" />
    </div>
  );
}
