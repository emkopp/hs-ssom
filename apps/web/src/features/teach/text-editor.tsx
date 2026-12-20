// The editor for written texts: Quill, with only what a stored text may hold (ADR 0022,
// specs/007-courses-cleanup). It is loaded only when someone writes.
//
// Quill's "core" build starts with no formats. Only the ones registered here exist, so
// anything else that is pasted, such as pictures, colors, or tables, is dropped. Its style
// file ships with the site, because the Content Security Policy blocks styles added to the
// page.
import { isLinkAddress, type TextBody } from '@hs-ssom/shared';
import Quill, { Delta } from 'quill/core';
import Bold from 'quill/formats/bold.js';
import Header from 'quill/formats/header.js';
import Indent from 'quill/formats/indent.js';
import Italic from 'quill/formats/italic.js';
import LinkFormat from 'quill/formats/link.js';
import ListItem from 'quill/formats/list.js';
import Clipboard from 'quill/modules/clipboard.js';
import Toolbar from 'quill/modules/toolbar.js';
import Snow from 'quill/themes/snow.js';
import { useEffect, useRef, useState } from 'react';
import { boldAndItalicAsTags } from './pasted.ts';
import { fromEditorOps, toEditorOps, type SoftBreak } from './text.ts';
import 'quill/dist/quill.snow.css';
import '../courses/courses.css';
import './teach.css';

const Embed = Quill.import('blots/embed') as typeof import('quill/blots/embed.js').default;

/** A new line that stays in the same list item. Quill has none of its own. */
class SoftBreakBlot extends Embed {
  static override blotName = 'softbreak';
  static override tagName = 'SPAN';
  static override className = 'ql-soft-break';

  static override create(value: SoftBreak) {
    const node = super.create(value) as HTMLElement;
    node.dataset.break = value === 'paragraph' ? 'paragraph' : 'line';
    node.append(document.createElement('br'));
    return node;
  }

  static override value(node: HTMLElement) {
    return node.dataset.break ?? 'line';
  }
}

/** Quill's pasting, which also keeps bold and italic that came as inline styles. */
class PasteClipboard extends Clipboard {
  override normalizeHTML(pasted: Document) {
    super.normalizeHTML(pasted);
    boldAndItalicAsTags(pasted);
  }
}

Quill.register(
  {
    'formats/bold': Bold,
    'formats/header': Header,
    'formats/indent': Indent,
    'formats/italic': Italic,
    'formats/link': LinkFormat,
    'formats/list': ListItem,
    'formats/softbreak': SoftBreakBlot,
    'modules/clipboard': PasteClipboard,
    'modules/toolbar': Toolbar,
    'themes/snow': Snow,
  },
  true,
);

const TOOLS = [
  { format: 'header', value: '2', name: 'Heading' },
  { format: 'bold', name: 'Bold' },
  { format: 'italic', name: 'Italic' },
  { format: 'list', value: 'bullet', name: 'Bulleted list' },
  { format: 'list', value: 'ordered', name: 'Numbered list' },
  { format: 'link', name: 'Link' },
];

/** The toolbar's buttons, with names. Quill finds them by class and draws their icons. */
function makeToolbar() {
  const bar = document.createElement('div');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Formatting');
  for (const { format, value, name } of TOOLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `ql-${format}`;
    if (value) button.value = value;
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', 'false');
    button.title = name;
    bar.append(button);
  }
  return bar;
}

interface Props {
  initial: TextBody;
  /** Starts with the keyboard in the text. */
  focused?: boolean;
  /** Called with the text as it would be stored, after every change. */
  onChange: (body: TextBody) => void;
}

/** "example.com" is taken to mean a web address. Others are left to be refused. */
const withScheme = (address: string) =>
  /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`;

export default function TextEditor({ initial, focused = false, onChange }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const editor = useRef<Quill>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  const start = useRef({ initial, focused });
  const [linking, setLinking] = useState(false);
  const [address, setAddress] = useState('');

  useEffect(() => {
    const place = holder.current!;
    const toolbar = makeToolbar();
    const field = document.createElement('div');
    place.append(toolbar, field);

    const quill = new Quill(field, {
      theme: 'snow',
      formats: ['bold', 'header', 'indent', 'italic', 'link', 'list', 'softbreak'],
      modules: {
        toolbar: {
          container: toolbar,
          handlers: {
            // In place of Quill's own link pop-up, whose box has no name.
            link(wanted: boolean) {
              if (wanted) {
                setLinking(true);
                return;
              }
              const range = quill.getSelection(true);
              if (range.length > 0) {
                quill.format('link', false, 'user');
                return;
              }
              // With only a cursor in a link, the whole link goes.
              const [link, offset] = quill.scroll.descendant(LinkFormat, range.index);
              if (link) {
                quill.formatText(range.index - offset, link.length(), 'link', false, 'user');
              }
            },
          },
        },
        keyboard: {
          bindings: {
            // Quill would type a tab character, and the keyboard could not leave the editor.
            // In a list, Tab at the start of a line still moves the item in.
            tab: null,
            'remove tab': null,
            'soft break': {
              key: 'Enter',
              shiftKey: true,
              handler(range: { index: number; length: number }) {
                quill.deleteText(range.index, range.length, 'user');
                quill.insertEmbed(range.index, 'softbreak', 'line', 'user');
                quill.setSelection(range.index + 1, 0, 'silent');
                return false;
              },
            },
          },
        },
        // Quill would otherwise keep the code of a pasted script as words.
        clipboard: {
          matchers: [['script, noscript, template, title, iframe, object', () => new Delta()]],
        },
        // No files can be dropped in.
        uploader: { mimetypes: [] },
      },
    });
    // Quill's link pop-up is not used.
    quill.container.querySelector('.ql-tooltip')?.remove();
    quill.root.setAttribute('role', 'textbox');
    quill.root.setAttribute('aria-multiline', 'true');
    quill.root.setAttribute('aria-label', 'Text');
    quill.setContents(new Delta(toEditorOps(start.current.initial) as Delta['ops']), 'silent');
    quill.history.clear();
    if (start.current.focused) quill.focus();

    const report = () => changed.current(fromEditorOps(quill.getContents().ops));
    report();
    quill.on('text-change', report);
    editor.current = quill;

    return () => {
      quill.off('text-change', report);
      editor.current = null;
      place.replaceChildren();
    };
  }, []);

  function applyLink() {
    const href = withScheme(address.trim());
    const quill = editor.current;
    if (!quill || !isLinkAddress(href)) return;
    // "true" brings back the place that was selected before the address box took over.
    quill.getSelection(true);
    quill.format('link', href, 'user');
    setLinking(false);
    setAddress('');
  }

  return (
    <div className="text-editor">
      {linking && (
        <div className="text-link">
          <input
            aria-label="Link address"
            autoFocus
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <button type="button" onClick={applyLink}>
            Save
          </button>
          <button type="button" onClick={() => setLinking(false)}>
            Cancel
          </button>
        </div>
      )}
      <div ref={holder} className="text-field" />
    </div>
  );
}
