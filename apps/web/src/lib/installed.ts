// Whether the page is open as an installed app, from its icon on the home screen. A browser
// that cannot say counts as not.
export const insideApp = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false;
