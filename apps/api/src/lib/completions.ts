// What a page is told of a completion: not the IDs that compare two, nor who recorded it.
import type { Completion } from '@hs-ssom/shared';
import type { KeptCompletion } from '../data/people.ts';

export const shown = ({ id, className, yearName, date, semester }: KeptCompletion): Completion => ({
  id,
  className,
  yearName,
  date,
  ...(semester === undefined ? {} : { semester }),
});
