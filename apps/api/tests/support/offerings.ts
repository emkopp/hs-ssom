// Stands in for the built classes in tests of other things: there are none.
import { vi } from 'vitest';
import type { OfferingStore } from '../../src/data/offerings.ts';

export const noClasses = () => ({
  offerings: {
    move: vi.fn<OfferingStore['move']>(async () => 'none'),
    find: vi.fn<OfferingStore['find']>(async () => undefined),
    attachment: vi.fn<OfferingStore['attachment']>(async () => undefined),
    attachments: vi.fn<OfferingStore['attachments']>(async () => []),
    people: vi.fn<OfferingStore['people']>(async () => []),
    attach: vi.fn<OfferingStore['attach']>(),
    detach: vi.fn<OfferingStore['detach']>(),
    previewCopy: vi.fn<OfferingStore['previewCopy']>(async () => ({
      add: [],
      already: [],
      leftOut: [],
    })),
    copy: vi.fn<OfferingStore['copy']>(async () => ({ added: [], leftOut: [] })),
    list: vi.fn<OfferingStore['list']>(async () => ({ move: 'none', offerings: [] })),
    get: vi.fn<OfferingStore['get']>(async () => undefined),
    save: vi.fn<OfferingStore['save']>(),
    deleteEntry: vi.fn<OfferingStore['deleteEntry']>(async () => undefined),
  },
});
