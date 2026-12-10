// Some programs, Google Docs among them, copy bold and italic as inline styles. The Content
// Security Policy stops the browser from reading those as styles, so Quill would lose them.
// The style's text can still be read, and is turned into the tags that mean the same.

const WEIGHT = /(?:^|;)\s*font-weight\s*:\s*([a-z0-9]+)/i;
const ITALIC = /(?:^|;)\s*font-style\s*:\s*italic/i;

/** Puts everything inside the element into a new element of this kind. */
function wrapContents(element: Element, tag: 'strong' | 'em') {
  const wrapper = element.ownerDocument.createElement(tag);
  wrapper.append(...element.childNodes);
  element.append(wrapper);
}

export function boldAndItalicAsTags(pasted: Document) {
  for (const element of pasted.body.querySelectorAll('[style]')) {
    const style = element.getAttribute('style') ?? '';
    if (ITALIC.test(style)) wrapContents(element, 'em');
    const weight = WEIGHT.exec(style)?.[1]?.toLowerCase();
    if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) {
      wrapContents(element, 'strong');
    } else if ((weight === 'normal' || weight === '400') && element.matches('b, strong')) {
      // Google Docs wraps everything it copies in a "bold" tag that is not bold.
      element.replaceWith(...element.childNodes);
    }
  }
}
