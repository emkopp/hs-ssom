// The editor for written texts: Quill, with only what a stored text may hold (ADR 0022,
// specs/010-teach-and-weeks/research.md R6). It is loaded only when someone writes. Its style
// file ships with the site, because the Content Security Policy blocks styles added to the
// page.
import { isLinkAddress, type TextBody } from '@hs-ssom/shared';
import Quill, { Delta } from 'quill/core';
import { useEffect, useRef, useState } from 'react';
import { formatLines, keepLinesAround, meetBlock, moveItems, toggleLink } from './commands.ts';
import { FORMATS, PASTE_MATCHERS } from './editor-formats.ts';
import { keepCursorInTables } from './table-block.ts';
import { fromEditorOps, toEditorOps } from './text.ts';
import { Toolbar, type Formats } from './toolbar.tsx';
import '../courses/courses.css';
import './teach.css';

interface Props {
  /** What the text is, for someone who cannot see it. */
  name: string;
  initial: TextBody;
  /** Starts with the keyboard in the text. */
  focused?: boolean;
  /** Called with the text as it would be stored: once at the start, and after every change. */
  onChange: (body: TextBody) => void;
}

/** "example.com" is taken to mean a web address. Others are left to be refused. */
const withScheme = (address: string) =>
  /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`;

type Range = { index: number; length: number };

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

export default function TextEditor({ name, initial, focused = false, onChange }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  const start = useRef({ name, initial, focused });
  const [editor, setEditor] = useState<Quill>();
  const [formats, setFormats] = useState<Formats>({});
  const [linking, setLinking] = useState(false);
  const [address, setAddress] = useState('');

  /** Has the toolbar show the formats at the cursor. */
  function look(quill: Quill) {
    const range = quill.getSelection();
    if (!range) return;
    const next = quill.getFormat(range);
    setFormats((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }

  useEffect(() => {
    const place = holder.current!;
    const field = document.createElement('div');
    place.append(field);

    const quill: Quill = new Quill(field, {
      formats: FORMATS,
      modules: {
        keyboard: {
          bindings: bindingsOf(
            () => quill,
            () => setLinking(true),
          ),
        },
        clipboard: { matchers: PASTE_MATCHERS },
        // No files can be dropped in.
        uploader: { mimetypes: [] },
      },
    });
    keepCursorInTables(quill);
    const { root } = quill;
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    root.setAttribute('aria-label', start.current.name);
    // The same look as on the page.
    root.classList.add('text-body');
    quill.setContents(new Delta(toEditorOps(start.current.initial) as Delta['ops']), 'silent');
    quill.history.clear();
    if (start.current.focused) quill.focus();

    const report = () => changed.current(fromEditorOps(quill.getContents().ops));
    report();
    const onText = () => {
      keepLinesAround(quill);
      report();
    };
    const onAny = () => look(quill);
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

  function applyLink() {
    const words = address.trim();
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
    closeLink();
  }

  function closeLink() {
    setLinking(false);
    setAddress('');
    editor?.focus();
  }

  return (
    <div className="text-editor">
      {editor && (
        <Toolbar
          quill={editor}
          formats={formats}
          askForLink={() => setLinking(true)}
          onUsed={() => look(editor)}
        />
      )}
      {linking && (
        <div className="text-link">
          <label>
            Link address
            <input
              autoFocus
              value={address}
              placeholder="example.com"
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === 'Escape') closeLink();
              }}
            />
          </label>
          <button type="button" onClick={applyLink}>
            Add link
          </button>
          <button type="button" className="button-quiet" onClick={closeLink}>
            Cancel
          </button>
        </div>
      )}
      <div ref={holder} className="text-field" />
    </div>
  );
}
