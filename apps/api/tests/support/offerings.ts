// Stands in for the built classes in tests of other things: there are none.
import { vi } from 'vitest';
import type { OfferingStore } from '../../src/data/offerings.ts';

export const noClasses = () => ({
  offerings: {
    list: vi.fn<OfferingStore['list']>(async () => ({ move: 'none', offerings: [] })),
    get: vi.fn<OfferingStore['get']>(async () => undefined),
    save: vi.fn<OfferingStore['save']>(),
    deleteEntry: vi.fn<OfferingStore['deleteEntry']>(async () => undefined),
  },
});
