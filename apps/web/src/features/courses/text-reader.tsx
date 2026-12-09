// Shows a stored text. It builds the page from the text's structure, element by element,
// and never inserts HTML: words are only ever words, whatever they look like.
import type { TextBody, TextMark, TextNode } from '@hs-ssom/shared';
import { Fragment, type ReactNode } from 'react';
import './courses.css';

function marked(node: TextNode, key: number): ReactNode {
  let shown: ReactNode = node.text;
  for (const mark of node.marks ?? ([] as TextMark[])) {
    if (mark.type === 'bold') shown = <strong>{shown}</strong>;
    else if (mark.type === 'italic') shown = <em>{shown}</em>;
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
  switch (node.type) {
    case 'text':
      return marked(node, key);
    case 'hardBreak':
      return <br key={key} />;
    case 'paragraph':
      return <p key={key}>{children}</p>;
    case 'heading': {
      const level = node.attrs?.level;
      return level === 3 ? (
        <h3 key={key}>{children}</h3>
      ) : level === 4 ? (
        <h4 key={key}>{children}</h4>
      ) : (
        <h2 key={key}>{children}</h2>
      );
    }
    case 'bulletList':
      return <ul key={key}>{children}</ul>;
    case 'orderedList':
      return <ol key={key}>{children}</ol>;
    case 'listItem':
      return <li key={key}>{children}</li>;
    case 'table':
      return (
        <table key={key}>
          <tbody>{children}</tbody>
        </table>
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
