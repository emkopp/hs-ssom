// What the editor knows. Quill's "core" build starts with no formats, so anything that is
// pasted and not registered here, such as pictures and colors, is dropped
// (specs/010-teach-and-weeks/research.md R6). None of it needs inline styles, which the
// Content Security Policy blocks.
import { BOX_KINDS } from '@hs-ssom/shared';
import Quill, { Delta } from 'quill/core';
import Bold from 'quill/formats/bold.js';
import Header from 'quill/formats/header.js';
import Indent from 'quill/formats/indent.js';
import Italic from 'quill/formats/italic.js';
import LinkFormat from 'quill/formats/link.js';
import ListItem from 'quill/formats/list.js';
import Underline from 'quill/formats/underline.js';
import Clipboard from 'quill/modules/clipboard.js';
import { formatsAsTags } from './pasted.ts';
import { TableBlock } from './table-block.ts';
import { gridOf } from './tables.ts';
import { TABLE, type SoftBreak } from './text.ts';

const { ClassAttributor, Scope } = Quill.import('parchment');
const Embed = Quill.import('blots/embed') as typeof import('quill/blots/embed.js').default;
const Inline = Quill.import('blots/inline') as typeof import('quill/blots/inline.js').default;
const BlockEmbed = Quill.import(
  'blots/block/embed',
) as typeof import('quill/blots/block.js').BlockEmbed;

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

class Highlight extends Inline {
  static override blotName = 'highlight';
  static override tagName = 'MARK';
}

class Rule extends BlockEmbed {
  static override blotName = 'rule';
  static override tagName = 'HR';

  /** Never centered or put in a box with the lines around it. */
  override format() {}
}

/** A list keeps to the left: a stored list has no alignment. */
class LineAlign extends ClassAttributor {
  override canAdd(node: HTMLElement, value: string) {
    return node.tagName !== 'LI' && super.canAdd(node, value);
  }
}

/** Quill's pasting, which also keeps formats that came as inline styles. */
class PasteClipboard extends Clipboard {
  override normalizeHTML(pasted: Document) {
    super.normalizeHTML(pasted);
    formatsAsTags(pasted);
  }
}

Quill.register(
  {
    'formats/align': new LineAlign('align', 'ql-align', {
      scope: Scope.BLOCK,
      whitelist: ['center'],
    }),
    'formats/bold': Bold,
    'formats/box': new ClassAttributor('box', 'ql-box', {
      scope: Scope.BLOCK,
      whitelist: [...BOX_KINDS],
    }),
    'formats/header': Header,
    'formats/highlight': Highlight,
    'formats/indent': Indent,
    'formats/italic': Italic,
    'formats/link': LinkFormat,
    'formats/list': ListItem,
    'formats/rule': Rule,
    'formats/softbreak': SoftBreakBlot,
    [`formats/${TABLE}`]: TableBlock,
    'formats/underline': Underline,
    'modules/clipboard': PasteClipboard,
  },
  true,
);

export const FORMATS = [
  'align',
  'bold',
  'box',
  'header',
  'highlight',
  'indent',
  'italic',
  'link',
  'list',
  'rule',
  'softbreak',
  TABLE,
  'underline',
];

type Matcher = (node: Node, delta: Delta) => Delta;

/** How pasted elements are read, where Quill's own way would lose something. */
export const PASTE_MATCHERS: [string, Matcher][] = [
  // Quill would otherwise keep the code of a pasted script as words.
  ['script, noscript, template, title, iframe, object', () => new Delta()],
  [
    'table',
    (node, delta) => {
      const grid = gridOf(node as HTMLTableElement);
      return grid ? new Delta().insert({ [TABLE]: grid }) : delta;
    },
  ],
  [
    '.text-box, blockquote',
    (node, delta) => {
      const asked = (node as HTMLElement).dataset.kind;
      const box = BOX_KINDS.find((kind) => kind === asked) ?? 'quote';
      return delta.compose(new Delta().retain(delta.length(), { box }));
    },
  ],
];
