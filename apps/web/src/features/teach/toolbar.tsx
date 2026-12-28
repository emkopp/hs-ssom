// The editor's toolbar (docs/specs/010-teach-and-weeks/contracts/pages.md "Behavior"): one stop for
// the Tab key, and the arrow keys go between its controls.
import type Quill from 'quill/core';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  addRule,
  addTable,
  clearFormats,
  formatLines,
  formatWords,
  moveItems,
  toggleLink,
} from './commands.ts';

/** The formats at the cursor, by the editor's names. */
export type Formats = Record<string, unknown>;
/** What needs an answer before it can be added. */
export type Asked = 'link' | 'picture' | 'video';
type Ask = (what: Asked) => void;

interface Tool {
  name: string;
  /** Drawn on a 24 by 24 grid. */
  icon: string;
  /** Only for what can be on or off. */
  isOn?: (formats: Formats) => boolean;
  press: (quill: Quill, isOn: boolean, ask: Ask) => void;
}

interface Choice {
  name: string;
  options: [value: string, words: string][];
  value: (formats: Formats) => unknown;
  choose: (quill: Quill, value: string) => void;
}

const words = (name: string, format: string, icon: string): Tool => ({
  name,
  icon,
  isOn: (formats) => formats[format] === true,
  press: (quill, isOn) => formatWords(quill, format, !isOn),
});

const list = (name: string, kind: string, icon: string): Tool => ({
  name,
  icon,
  isOn: (formats) => formats.list === kind,
  press: (quill, isOn) =>
    formatLines(quill, isOn ? { list: false, indent: false } : { list: kind }),
});

/** In groups, with a line between them. */
const GROUPS: (Tool | Choice)[][] = [
  [
    {
      name: 'Undo',
      icon: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3',
      press: (quill) => quill.history.undo(),
    },
    {
      name: 'Redo',
      icon: 'm16 5 4 4-4 4m4-4H10a6 6 0 0 0 0 12h3',
      press: (quill) => quill.history.redo(),
    },
  ],
  [
    {
      name: 'Text style',
      options: [
        ['', 'Normal text'],
        ['2', 'Heading'],
        ['3', 'Subheading'],
        ['4', 'Small heading'],
      ],
      value: (formats) => formats.header,
      choose: (quill, value) =>
        formatLines(quill, { indent: false, header: value ? Number(value) : false }),
    },
  ],
  [
    words('Bold', 'bold', 'M7 4h6a4 4 0 0 1 0 8H7zm0 8h7a4 4 0 0 1 0 8H7z'),
    words('Italic', 'italic', 'M11 4h7M6 20h7M15 4 9 20'),
    words('Underline', 'underline', 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14'),
    words('Highlight', 'highlight', 'm14 4 6 6-8 8H8l-2-2v-4zM4 21h16'),
  ],
  [
    list('Bulleted list', 'bullet', 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'),
    list(
      'Numbered list',
      'ordered',
      'M10 6h10M10 12h10M10 18h10M4 4h1.5v4M4 8h3M4 14.5c0-2 3-2 3 0 0 1.5-3 2-3 4h3',
    ),
    {
      name: 'Move out',
      icon: 'M4 5h16M11 12h9M4 19h16M7 9l-3 3 3 3',
      press: (quill) => void moveItems(quill, -1),
    },
    {
      name: 'Move in',
      icon: 'M4 5h16M11 12h9M4 19h16M4 9l3 3-3 3',
      press: (quill) => void moveItems(quill, 1),
    },
  ],
  [
    {
      name: 'Align left',
      icon: 'M4 5h16M4 10h10M4 15h16M4 20h10',
      isOn: (formats) => formats.align === undefined,
      press: (quill) => formatLines(quill, { align: false }),
    },
    {
      name: 'Center',
      icon: 'M4 5h16M7 10h10M4 15h16M7 20h10',
      isOn: (formats) => formats.align === 'center',
      press: (quill, isOn) => formatLines(quill, { align: isOn ? false : 'center' }),
    },
  ],
  [
    {
      name: 'Quote',
      icon: 'M5 5v14M10 8h10M10 12h10M10 16h6',
      isOn: (formats) => formats.box === 'quote',
      press: (quill, isOn) => formatLines(quill, { box: isOn ? false : 'quote' }),
    },
    {
      name: 'Add a box',
      options: [
        ['', 'Box…'],
        ['scripture', 'Scripture'],
        ['key', 'Key point'],
        ['todo', 'To do'],
      ],
      value: (formats) => formats.box,
      choose: (quill, value) => formatLines(quill, { box: value || false }),
    },
    { name: 'Dividing line', icon: 'M3 12h18M7 6h10M7 18h10', press: addRule },
    {
      name: 'Link',
      icon: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
      isOn: (formats) => Boolean(formats.link),
      press: (quill, _isOn, ask) => toggleLink(quill, () => ask('link')),
    },
    {
      name: 'Picture',
      icon: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
      press: (_quill, _isOn, ask) => ask('picture'),
    },
    { name: 'Table', icon: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14', press: addTable },
    {
      name: 'YouTube video',
      icon: 'M3 6h18v12H3zM10 9.5v5l4.5-2.5z',
      press: (_quill, _isOn, ask) => ask('video'),
    },
  ],
  [
    {
      name: 'Clear formatting',
      icon: 'M6 5h13M12 5l-3 14M4 20h8M16 15l5 5m0-5-5 5',
      press: clearFormats,
    },
  ],
];

const NAMES = GROUPS.flat().map(({ name }) => name);

interface Props {
  quill: Quill;
  formats: Formats;
  /** Opens the box that asks for what is to be added. */
  ask: Ask;
  /** Called after each use, because not every one changes the text or the selection. */
  onUsed: () => void;
}

export function Toolbar({ quill, formats, ask, onUsed }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  /** The control that the Tab key comes to: the last one used. */
  const [stop, setStop] = useState(NAMES[0]!);
  const byKeyboard = useRef(false);

  function go(event: KeyboardEvent) {
    byKeyboard.current = true;
    const now = NAMES.indexOf(stop);
    const places: Record<string, number> = {
      ArrowRight: (now + 1) % NAMES.length,
      ArrowLeft: (now - 1 + NAMES.length) % NAMES.length,
      // In a choice, these keys belong to it.
      ...(event.target instanceof HTMLSelectElement ? {} : { Home: 0, End: NAMES.length - 1 }),
    };
    const next = places[event.key];
    if (next === undefined) return;
    event.preventDefault();
    bar.current?.querySelectorAll<HTMLElement>('button, select')[next]?.focus();
  }

  function control(one: Tool | Choice): ReactNode {
    const shared = {
      'aria-label': one.name,
      title: one.name,
      tabIndex: one.name === stop ? 0 : -1,
      onFocus: () => setStop(one.name),
    };
    if ('options' in one) {
      const value = String(one.value(formats) ?? '');
      return (
        <select
          key={one.name}
          {...shared}
          value={one.options.some(([known]) => known === value) ? value : ''}
          onChange={(event) => {
            const choice = event.target;
            one.choose(quill, choice.value);
            onUsed();
            // The arrow keys choose one after another, so the keyboard stays here.
            if (byKeyboard.current) choice.focus();
          }}
        >
          {one.options.map(([known, shown]) => (
            <option key={known} value={known}>
              {shown}
            </option>
          ))}
        </select>
      );
    }
    const isOn = one.isOn?.(formats);
    return (
      <button
        key={one.name}
        type="button"
        {...shared}
        aria-pressed={isOn}
        onClick={() => {
          one.press(quill, isOn ?? false, ask);
          onUsed();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={one.icon} />
        </svg>
      </button>
    );
  }

  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label="Formatting"
      className="text-tools"
      onKeyDown={go}
      onPointerDown={() => {
        byKeyboard.current = false;
      }}
    >
      {GROUPS.map((group, place) => (
        <div key={place} className="text-tool-group">
          {group.map(control)}
        </div>
      ))}
    </div>
  );
}
