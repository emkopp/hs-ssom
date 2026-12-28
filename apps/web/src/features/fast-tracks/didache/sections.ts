// The lasting names of the sixteen sections, under which a reader's progress is kept. A name is
// never changed or used for something else.
import { CHAPTERS } from './text.ts';

export const sectionName = (c: number) => String(c);

export const SECTIONS: readonly string[] = CHAPTERS.map(({ n }) => sectionName(n));
