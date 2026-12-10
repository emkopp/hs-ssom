// How PDF.js is set up so that it works under the site's security rules (research R5,
// ADR 0020). Kept apart from the viewer so a test can check it without loading the library.
//
// The rules allow only the site's own files, so:
// - fonts are drawn as shapes instead of being loaded as fonts from a "blob:" or "data:"
//   address, which `font-src 'self'` would block;
// - WebAssembly is not used, which would need its own permission;
// - the page content comes from this site's own worker file (`worker-src 'self'`), and the
//   document's bytes are fetched by the page and handed over, so the worker needs no
//   connection of its own.
export const PDF_SETTINGS = {
  disableFontFace: true,
  useWasm: false,
  useWorkerFetch: false,
} as const;

/** How large pages are drawn. The reader's width scales them, and zooming in stays sharp. */
export const PDF_SCALE = 1.5;

/** The zoom steps, as percentages of the reader's width. courses.css has a rule for each. */
export const PDF_ZOOMS = [50, 75, 100, 125, 150, 200];
