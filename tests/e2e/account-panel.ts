// The panel behind the round button in the header, where "Your account" and "Sign out" are
// (docs/specs/023-account-and-navigation). The browser and end-to-end tests open it here.
import type { Page } from '@playwright/test';

export const accountButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: /^Your account/ });

export const openAccount = (page: Page) => accountButton(page).click();
