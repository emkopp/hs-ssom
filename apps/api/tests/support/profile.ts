// Stands in for the links and pictures in tests of other things: there are none.
import { vi } from 'vitest';
import type { PictureStore } from '../../src/data/person-pictures.ts';
import type { LinkStore } from '../../src/data/profile-links.ts';

const none = { links: {}, private: true, version: 0 };

export const noProfile = () => ({
  links: {
    get: vi.fn<LinkStore['get']>(async () => none),
    save: vi.fn<LinkStore['save']>(async () => none),
    setPrivate: vi.fn<LinkStore['setPrivate']>(async () => none),
    removeOwn: vi.fn<LinkStore['removeOwn']>(async () => undefined),
    removeByAdmin: vi.fn<LinkStore['removeByAdmin']>(async () => undefined),
  },
  pictures: {
    link: vi.fn<PictureStore['link']>(async (userId) => `https://pictures.example/${userId}`),
    save: vi.fn<PictureStore['save']>(),
    removeOwn: vi.fn<PictureStore['removeOwn']>(async () => undefined),
    removeByAdmin: vi.fn<PictureStore['removeByAdmin']>(async () => undefined),
  },
});
