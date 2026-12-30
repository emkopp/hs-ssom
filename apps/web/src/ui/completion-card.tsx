// One completion, as the person and staff read it.
import type { Completion } from '@hs-ssom/shared';
import type { ReactNode } from 'react';
import { writtenDay } from './dates.ts';

export const completionName = ({ className, yearName }: Completion) => `${className} · ${yearName}`;

export function CompletionCard({
  completion,
  children,
}: {
  completion: Completion;
  /** What can be done with it. */
  children?: ReactNode;
}) {
  const { date, semester } = completion;
  return (
    <li className="card">
      <p className="applicant-name">{completionName(completion)}</p>
      <p>
        Completed {writtenDay(date)}
        {semester && ` · ${semester}`}
      </p>
      {children}
    </li>
  );
}
