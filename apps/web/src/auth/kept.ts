// What the browser keeps for "Keep me signed in on this device" (ADR 0031). Only this file
// touches either item:
//
//   the entry  in localStorage, shared by every tab: the refresh token and nothing else
//   the mark   in sessionStorage, one tab's own: this tab's sign-in is the kept one
//
// Storage can be blocked, full, or silent about failing. All of these mean that nothing is
// kept, and the sign-in is an ordinary one. Nothing here is written to the console.

const ENTRY = 'hs-ssom.kept-sign-in';
const MARK = 'hs-ssom.kept-tab';

/** The refresh token in an entry's text, or null if it cannot be read as one. */
function tokenOf(text: string): string | null {
  try {
    const entry = JSON.parse(text) as { v?: unknown; refreshToken?: unknown } | null;
    return entry?.v === 1 && typeof entry.refreshToken === 'string' && entry.refreshToken !== ''
      ? entry.refreshToken
      : null;
  } catch {
    return null;
  }
}

/** The kept refresh token, or null. An entry that cannot be read is removed. */
export function keptToken(): string | null {
  try {
    const text = window.localStorage.getItem(ENTRY);
    if (text === null) return null;
    const token = tokenOf(text);
    if (token === null) window.localStorage.removeItem(ENTRY);
    return token;
  } catch {
    return null;
  }
}

/** For what to show before sign-in is ready. It says nothing about who is signed in. */
export const hasKept = () => keptToken() !== null;

/** True only if the entry reads back as it was written. */
export function keepToken(refreshToken: string): boolean {
  const text = JSON.stringify({ v: 1, refreshToken });
  try {
    window.localStorage.setItem(ENTRY, text);
    return window.localStorage.getItem(ENTRY) === text;
  } catch {
    return false;
  }
}

export function removeKeptToken(): void {
  try {
    window.localStorage.removeItem(ENTRY);
  } catch {
    // Nothing can be removed from storage that cannot be reached, and nothing was kept.
  }
}

/** Whether a change that the browser reports is one to the entry, or to everything. */
export const isKeptChange = (key: string | null) => key === null || key === ENTRY;

export function isMarked(): boolean {
  try {
    return window.sessionStorage.getItem(MARK) !== null;
  } catch {
    return false;
  }
}

/** True if the mark was set. */
export function mark(): boolean {
  try {
    window.sessionStorage.setItem(MARK, '1');
    return isMarked();
  } catch {
    return false;
  }
}

export function unmark(): void {
  try {
    window.sessionStorage.removeItem(MARK);
  } catch {
    // As above.
  }
}
