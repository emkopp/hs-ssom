// Shows a stored text. It builds the page from the text's structure, element by element,
// and never inserts HTML: words are only ever words, whatever they look like.
import type { BoxKind, TextBody, TextMark, TextNode } from '@hs-ssom/shared';
import { Fragment, type ReactNode } from 'react';
import './courses.css';

/** The name that each kind of box shows. A quote needs none. */
const BOX_NAMES: Record<Exclude<BoxKind, 'quote'>, string> = {
  scripture: 'Scripture',
  key: 'Key point',
  todo: 'To do',
};

function marked(node: TextNode, key: number): ReactNode {
  let shown: ReactNode = node.text;
  for (const mark of node.marks ?? ([] as TextMark[])) {
    if (mark.type === 'bold') shown = <strong>{shown}</strong>;
    else if (mark.type === 'italic') shown = <em>{shown}</em>;
    else if (mark.type === 'underline') shown = <u>{shown}</u>;
    else if (mark.type === 'highlight') shown = <mark>{shown}</mark>;
    else if (mark.attrs) {
      // Opens in a new tab, and tells that page nothing about this one.
      shown = (
        <a href={mark.attrs.href} target="_blank" rel="noopener noreferrer">
          {shown}
        </a>
      );
    }
  }
  return <Fragment key={key}>{shown}</Fragment>;
}

function show(node: TextNode, key: number): ReactNode {
  const children = (node.content ?? []).map(show);
  const className = node.attrs?.align === 'center' ? 'centered' : undefined;
  switch (node.type) {
    case 'text':
      return marked(node, key);
    case 'hardBreak':
      return <br key={key} />;
    case 'paragraph':
      return (
        <p key={key} className={className}>
          {children}
        </p>
      );
    case 'heading': {
      const level = node.attrs?.level;
      const Heading = level === 3 ? 'h3' : level === 4 ? 'h4' : 'h2';
      return (
        <Heading key={key} className={className}>
          {children}
        </Heading>
      );
    }
    case 'box': {
      const kind = node.attrs?.kind;
      if (!kind || kind === 'quote') return <blockquote key={key}>{children}</blockquote>;
      return (
        <div key={key} className="text-box" data-kind={kind}>
          <p className="text-box-label">{BOX_NAMES[kind]}</p>
          {children}
        </div>
      );
    }
    case 'rule':
      return <hr key={key} />;
    case 'bulletList':
      return <ul key={key}>{children}</ul>;
    case 'orderedList':
      return <ol key={key}>{children}</ol>;
    case 'listItem':
      return <li key={key}>{children}</li>;
    case 'table':
      return (
        // A wide table scrolls by itself, which the keyboard can do only when it can go there.
        <div key={key} className="table-scroll" tabIndex={0} role="group" aria-label="Table">
          <table>
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    case 'tableRow':
      return <tr key={key}>{children}</tr>;
    case 'tableHeader':
      return (
        <th key={key} colSpan={node.attrs?.colspan ?? 1} rowSpan={node.attrs?.rowspan ?? 1}>
          {children}
        </th>
      );
    case 'tableCell':
      return (
        <td key={key} colSpan={node.attrs?.colspan ?? 1} rowSpan={node.attrs?.rowspan ?? 1}>
          {children}
        </td>
      );
    default:
      // Nothing else can be in a text that passed the check.
      return null;
  }
}

export function TextReader({ body }: { body: TextBody }) {
  return <div className="text-body">{body.content.map(show)}</div>;
}
