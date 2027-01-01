// Which course a page is about: the course of a program and year level, or that of a built
// class. One set of pages serves both (docs/specs/024-class-builder/plan.md D9), and this is the
// one place that knows their addresses.
import { linkOptions } from '@tanstack/react-router';

export type CourseAt = { classId: string; yearId: string } | { offeringId: string };

export const isBuilt = (at: CourseAt): at is { offeringId: string } => 'offeringId' in at;

/** What tells one course from another, for queries and for React. */
export const keyOf = (at: CourseAt): string[] =>
  isBuilt(at) ? ['class', at.offeringId] : [at.classId, at.yearId];

/** "teaching" gives the address in Teach, and otherwise the one for reading. */
export function courseLink(at: CourseAt, teaching = false) {
  return isBuilt(at)
    ? linkOptions({
        to: teaching ? '/teach/classes/$offeringId' : '/classes/$offeringId',
        params: { offeringId: at.offeringId },
      })
    : linkOptions({
        to: teaching ? '/teach/$classId/$yearId' : '/courses/$classId/$yearId',
        params: { classId: at.classId, yearId: at.yearId },
      });
}

export function weekLink(at: CourseAt, sectionId: string, teaching = false) {
  return isBuilt(at)
    ? linkOptions({
        to: teaching
          ? '/teach/classes/$offeringId/weeks/$sectionId'
          : '/classes/$offeringId/weeks/$sectionId',
        params: { offeringId: at.offeringId, sectionId },
      })
    : linkOptions({
        to: teaching
          ? '/teach/$classId/$yearId/weeks/$sectionId'
          : '/courses/$classId/$yearId/weeks/$sectionId',
        params: { classId: at.classId, yearId: at.yearId, sectionId },
      });
}

export function syllabusLink(at: CourseAt, teaching = false) {
  return isBuilt(at)
    ? linkOptions({
        to: teaching ? '/teach/classes/$offeringId/syllabus' : '/classes/$offeringId/syllabus',
        params: { offeringId: at.offeringId },
      })
    : linkOptions({
        to: teaching ? '/teach/$classId/$yearId/syllabus' : '/courses/$classId/$yearId/syllabus',
        params: { classId: at.classId, yearId: at.yearId },
      });
}

export function itemLink(at: CourseAt, itemId: string, teaching = false) {
  return isBuilt(at)
    ? linkOptions({
        to: teaching
          ? '/teach/classes/$offeringId/items/$itemId'
          : '/classes/$offeringId/items/$itemId',
        params: { offeringId: at.offeringId, itemId },
      })
    : linkOptions({
        to: teaching
          ? '/teach/$classId/$yearId/items/$itemId'
          : '/courses/$classId/$yearId/items/$itemId',
        params: { classId: at.classId, yearId: at.yearId, itemId },
      });
}
