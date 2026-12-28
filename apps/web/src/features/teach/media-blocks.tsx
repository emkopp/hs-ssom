// Pictures and videos in the editor: each is one block between lines, drawn as readers see it
// (docs/specs/010-teach-and-weeks/data-model.md "Between the stored body and the editor").
import {
  videoPage,
  type PictureAttrs,
  type PictureLinks,
  type TextNode,
  type VideoAttrs,
} from '@hs-ssom/shared';
import type { BlockEmbed as BlockEmbedType } from 'quill/blots/block.js';
import Quill from 'quill/core';
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { TextReader } from '../courses/text-reader.tsx';
import { KEPT_INSIDE } from './table-block.ts';

const BlockEmbed = Quill.import('blots/block/embed') as typeof BlockEmbedType;

/** The links to pictures, which are not part of a text. Each block is drawn again when they
    change, because Quill, and not the page around it, makes the blocks. */
let shown: { pictures: PictureLinks; askAgain?: (() => void) | undefined } = { pictures: {} };
const watchers = new Set<() => void>();

export function showPicturesWith(pictures: PictureLinks, askAgain = shown.askAgain) {
  shown = { pictures: { ...shown.pictures, ...pictures }, askAgain };
  watchers.forEach((tell) => tell());
}

function watch(tell: () => void) {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}

function AsRead({ node }: { node: TextNode }) {
  const links = useSyncExternalStore(watch, () => shown);
  return <TextReader body={{ type: 'doc', content: [node] }} {...links} />;
}

const values = new WeakMap<Node, unknown>();

/** Selects the whole block, so that it can be deleted, cut, or copied. */
function select(block: HTMLElement) {
  const quill = Quill.find(block.closest('.ql-container')!) as Quill;
  // Deleting it is then undone by itself, and not with what was typed just before.
  quill.history.cutoff();
  quill.setSelection(quill.getIndex(Quill.find(block) as BlockEmbedType), 1, 'user');
}

class MediaBlock extends BlockEmbed {
  static override tagName = 'DIV';

  static override create(value: PictureAttrs | VideoAttrs) {
    const block = super.create(value) as HTMLElement;
    block.classList.add('media-block');
    block.setAttribute('contenteditable', 'false');
    block.addEventListener('mousedown', (event) => {
      if ((event.target as Element).closest('a, button, iframe')) return;
      event.preventDefault();
      select(block);
    });
    // The keys and presses of a video's own controls are not the editor's.
    for (const name of KEPT_INSIDE) block.addEventListener(name, (e) => e.stopPropagation());
    values.set(block, value);
    createRoot(block).render(<AsRead node={{ type: this.blotName, attrs: { ...value } }} />);
    return block;
  }

  static override value(block: HTMLElement) {
    return values.get(block);
  }

  /** Never centered or put in a box with the lines around it. */
  override format() {}

  /** Having this makes Quill leave the inside alone. It is meant for changes sent by others. */
  updateContent() {}
}

export class PictureBlock extends MediaBlock {
  static override blotName = 'picture';
  static override className = 'picture-block';

  /** For copying: only which picture it is. The editor it came from knows the rest. */
  html() {
    const { id, alt } = values.get(this.domNode) as PictureAttrs;
    const figure = document.createElement('figure');
    figure.dataset.picture = id;
    figure.textContent = alt;
    return figure.outerHTML;
  }
}

export class VideoBlock extends MediaBlock {
  static override blotName = 'video';
  static override className = 'video-block';

  /** For copying: marked as on a page, and for other programs a link. */
  html() {
    const { id, title, start } = values.get(this.domNode) as VideoAttrs;
    const figure = document.createElement('figure');
    Object.assign(figure.dataset, { video: id, title, start: String(start) });
    const link = document.createElement('a');
    link.href = videoPage(id, start);
    link.textContent = title;
    figure.append(link);
    return figure.outerHTML;
  }
}
