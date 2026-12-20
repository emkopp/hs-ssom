// What other programs copy, made into tags and classes that the editor knows.
//
// Some programs, Google Docs among them, copy formats as inline styles. The Content Security
// Policy stops the browser from reading those as styles, so Quill would lose them. The style's
// text can still be read, and is turned into the tags that mean the same.

const WEIGHT = /(?:^|;)\s*font-weight\s*:\s*([a-z0-9]+)/i;
const ITALIC = /(?:^|;)\s*font-style\s*:\s*italic/i;
const UNDERLINE = /(?:^|;)\s*text-decoration(?:-line)?\s*:[^;]*\bunderline\b/i;
const CENTER = /(?:^|;)\s*text-align\s*:\s*center/i;

/** Headings of levels that a text does not have, and the nearest that it has. */
const HEADINGS = { h1: 'h2', h5: 'h4', h6: 'h4' };

/** Puts everything inside the element into a new element of this kind. */
function wrapContents(element: Element, tag: 'strong' | 'em' | 'u') {
  const wrapper = element.ownerDocument.createElement(tag);
  wrapper.append(...element.childNodes);
  element.append(wrapper);
}

export function formatsAsTags(pasted: Document) {
  for (const [from, to] of Object.entries(HEADINGS)) {
    for (const heading of pasted.body.querySelectorAll(from)) {
      const nearest = pasted.createElement(to);
      const style = heading.getAttribute('style');
      if (style) nearest.setAttribute('data-style', style);
      nearest.append(...heading.childNodes);
      heading.replaceWith(nearest);
    }
  }
  // The name a box shows on a page is not one of its words.
  pasted.body.querySelectorAll('.text-box-label').forEach((label) => label.remove());

  for (const element of pasted.body.querySelectorAll('[style], [data-style]')) {
    const style = element.getAttribute('style') ?? element.getAttribute('data-style') ?? '';
    if (CENTER.test(style)) element.classList.add('ql-align-center');
    if (ITALIC.test(style)) wrapContents(element, 'em');
    // Every link is underlined, so that says nothing.
    if (UNDERLINE.test(style) && !element.closest('a') && !element.querySelector('a')) {
      wrapContents(element, 'u');
    }
    const weight = WEIGHT.exec(style)?.[1]?.toLowerCase();
    if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) {
      // A heading is heavy already.
      if (!element.closest('h2, h3, h4')) wrapContents(element, 'strong');
    } else if ((weight === 'normal' || weight === '400') && element.matches('b, strong')) {
      // Google Docs wraps everything it copies in a "bold" tag that is not bold.
      element.replaceWith(...element.childNodes);
    }
  }
}
