// The date and the numbered steps, read from the architecture guide
// (docs/architecture/README.md), so that the page and the guide cannot differ
// (docs/specs/016-fast-tracks research R3). The guide says what form it must keep, and a test
// checks that this reads all of it.

export interface Step {
  number: number;
  title: string;
  /** Words, with `code` still between backticks. */
  text: string;
}

export interface Guide {
  /** The day the diagrams were checked, as YYYY-MM-DD. */
  date: string;
  groups: { title: string; steps: Step[] }[];
}

/** A link is shown as its words: the guide's addresses are paths in the repository. */
const plain = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');

export function readGuide(markdown: string): Guide {
  const text = markdown.replace(/\r\n/g, '\n');
  const date = /as defined in code on (\d{4}-\d{2}-\d{2})/.exec(text)?.[1];
  const section = text.split(/^## Steps$/m)[1]?.split(/^## /m)[0];
  if (!date || !section) throw new Error('The architecture guide has no date or no steps.');

  const groups = section
    .split(/^### /m)
    .slice(1)
    .map((group) => {
      const [title = '', ...rest] = group.split('\n');
      // A step goes on for as long as its lines are indented.
      const items = rest.join('\n').match(/^\d+\. .*(?:\n {3}.*)*/gm) ?? [];
      const steps = items.map((item) => {
        const words = item.replace(/\s*\n\s*/g, ' ');
        const found = /^(\d+)\. \*\*(.+?)\*\* (.+)$/.exec(words);
        if (!found) throw new Error(`A step in the architecture guide has no title: ${words}`);
        const [, number, name = '', rest_ = ''] = found;
        return { number: Number(number), title: name, text: plain(rest_).trim() };
      });
      return { title: title.trim(), steps };
    });
  if (!groups.some((group) => group.steps.length > 0)) {
    throw new Error('The architecture guide has no steps.');
  }
  return { date, groups };
}
