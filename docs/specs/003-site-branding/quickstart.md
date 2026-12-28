# Quickstart: Proving the Branding Works

## Prerequisites

- The home page shows the approved text in [contracts/home-page.md](contracts/home-page.md).
- For local viewing: [Working locally](../../../README.md#working-locally). Signing in locally
  needs the deployed dev environment.

## Step 1: Home page (after change A)

1. Before merging, run `npm run dev` and open `http://localhost:5173` on a wide and a
   narrow window.
2. Merge and approve the release. **Expect**: its browser tests pass, including the brand
   checks.
3. Open `https://dev.hs-ssom.org` on a computer and a phone. **Expect**: the
   [page frame](contracts/brand.md#page-frame), the approved text, and no sideways
   scrolling (SC-003).
4. Show it to someone: within 5 seconds, can they name the school and find how to sign in
   (SC-001)?
5. Move through the page with Tab only. **Expect**: every control reached, focus clearly
   visible (SC-002).
6. Enlarge text to 200%. **Expect**: nothing cut off.

## Step 2: Notes (after change B)

1. Sign in, add a note with a long word, refresh, delete it, and sign out, by keyboard
   (SC-002, SC-006). Earlier notes are still there.
2. Turn off the network and try to add a note. **Expect**: a written message.

## Step 3: Sign-in pages and the rest (after change C)

1. Open **Sign in**, **Sign up**, and **Forgot password**. **Expect**: the
   [settings](contracts/brand.md#sign-in-page-settings) and a readable logo.
2. Open an address that does not exist. **Expect**: the branded page with a way home.
3. Approve the look of the home, notes, and sign-in pages on a computer and a phone
   (SC-007).

## Later

- Check cost before credits once billing data has caught up (SC-008).
