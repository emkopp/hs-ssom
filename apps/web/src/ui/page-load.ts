// Loads the page again, at the same address. Apart from the button so that a test can see it
// happen: the test browser cannot reload a page.
export const pageLoad = {
  again(): void {
    window.location.reload();
  },
};
