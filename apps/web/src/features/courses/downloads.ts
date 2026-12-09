// Starts a download. Apart from the pages so that a test can see it happen: the browser
// leaves the page for the file's address, and the file is saved under its own name because
// the link says to (research R3).
export const downloads = {
  start(url: string): void {
    window.location.assign(url);
  },
};
