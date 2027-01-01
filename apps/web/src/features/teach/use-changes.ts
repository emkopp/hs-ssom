// The changes a teacher makes to a class. Each carries a key that stays the same until it
// succeeds, so trying again cannot apply it twice, and the version it was made from, so a
// change made meanwhile by someone else is refused rather than overwritten.
import {
  TITLE_MAX_LENGTH,
  type Course,
  type SaveCourse,
  type SaveSyllabus,
  type SaveText,
  type TextBody,
} from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import type { CoursePlace } from '../courses/api.ts';
import { keyOf } from '../courses/place.ts';
import { ApiError, SignInRequiredError } from '../notes/api.ts';
import {
  addDocument,
  addText,
  saveCourse,
  saveSyllabus,
  saveText,
  sendFile,
  startUpload,
} from './api.ts';

function useKeys() {
  const keys = useRef(new Map<string, string>());
  return {
    /** The same key each time for the same thing. */
    of(thing: unknown): string {
      const id = JSON.stringify(thing);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return key;
    },
    clear: () => keys.current.clear(),
  };
}

function useAfterwards({ auth, at }: CoursePlace) {
  const queryClient = useQueryClient();
  const reread = (...names: string[]) =>
    Promise.all(
      names.map((name) => queryClient.invalidateQueries({ queryKey: [name, ...keyOf(at)] })),
    );
  return {
    saved: (course: Course) => queryClient.setQueryData(['teach-course', ...keyOf(at)], course),
    rereadTeaching: () => reread('teach-course', 'teach-week', 'teach-syllabus'),
    /** What readers see is asked for again when someone next looks at it. */
    forgetReading() {
      void reread('course', 'week', 'text', 'syllabus');
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['teach-courses'] });
      void queryClient.invalidateQueries({ queryKey: ['classes'] });
      void queryClient.invalidateQueries({ queryKey: ['teach-classes'] });
    },
    failed(error: Error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      else if (error instanceof ApiError && error.code === 'conflict') {
        return reread('teach-course', 'teach-week');
      }
    },
  };
}

/** The whole outline as a change sends it: items by ID and title only. */
const outlineOf = ({ version, thisWeek, syllabusOpen, sections }: Course): SaveCourse => ({
  version,
  thisWeek,
  syllabusOpen,
  sections: sections.map((one) => ({
    ...one,
    items: one.items.map(({ id, title }) => ({ id, title })),
  })),
});

export interface Outline {
  course: Course;
  error: Error | null;
  /** Does nothing while another change is being saved. `done` is called once it is saved. */
  change(make: (outline: SaveCourse) => SaveCourse, done?: () => void): void;
}

/** Changes of the weeks: their order, names, dates, and items, and which are open. */
export function useOutline(place: CoursePlace, course: Course): Outline {
  const keys = useKeys();
  const afterwards = useAfterwards(place);
  const save = useMutation({
    mutationFn: (change: SaveCourse) => saveCourse(place, change, keys.of(change)),
    onSuccess(saved) {
      keys.clear();
      afterwards.saved(saved);
      afterwards.forgetReading();
    },
    onError: afterwards.failed,
  });
  return {
    course,
    error: save.error,
    change(make, done) {
      if (save.isPending) return;
      save.mutateAsync(make(outlineOf(course))).then(done, () => {
        // Shown from "error".
      });
    },
  };
}

export function useAddText(place: CoursePlace, sectionId: string) {
  const keys = useKeys();
  const afterwards = useAfterwards(place);
  return useMutation({
    mutationFn: (text: { title: string; body: TextBody }) =>
      addText(place, sectionId, text, keys.of(text)),
    async onSuccess() {
      keys.clear();
      afterwards.forgetReading();
      await afterwards.rereadTeaching();
    },
    onError: afterwards.failed,
  });
}

/** Writes over words that are there already. Being refused leaves the writing on the page. */
function useSaveWords<Change>(
  place: CoursePlace,
  save: (change: Change, key: string) => Promise<unknown>,
) {
  const keys = useKeys();
  const afterwards = useAfterwards(place);
  return useMutation({
    mutationFn: (change: Change) => save(change, keys.of(change)),
    async onSuccess() {
      keys.clear();
      afterwards.forgetReading();
      await afterwards.rereadTeaching();
    },
    onError(error) {
      if (error instanceof SignInRequiredError) place.auth.signIn();
    },
  });
}

export const useSaveText = (place: CoursePlace, itemId: string) =>
  useSaveWords(place, (change: SaveText, key) => saveText(place, itemId, change, key));

export const useSaveSyllabus = (place: CoursePlace) =>
  useSaveWords(place, (change: SaveSyllabus, key) => saveSyllabus(place, change, key));

/** A document's title starts as its file name, without the ending that says its kind. */
function titleOf(fileName: string): string {
  const name = fileName
    .replace(/\.[A-Za-z0-9]+$/, '')
    .replace(/[\p{Cc}\p{Surrogate}]/gu, '')
    .trim();
  return [...name].slice(0, TITLE_MAX_LENGTH).join('').trim() || 'Document';
}

/** Asks for a signed form, sends the file straight to storage, and then asks to add it. */
export function useAddDocument(place: CoursePlace, sectionId: string) {
  const keys = useKeys();
  const afterwards = useAfterwards(place);
  return useMutation({
    mutationFn: async (file: File) => {
      const { name, size, lastModified } = file;
      const keyFor = (step: string) => keys.of([step, name, size, lastModified]);
      const form = await startUpload(place, sectionId, { fileName: name, size }, keyFor('upload'));
      await sendFile(form, file);
      const document = { uploadId: form.uploadId, title: titleOf(name) };
      return addDocument(place, sectionId, document, keyFor('add'));
    },
    async onSuccess() {
      keys.clear();
      afterwards.forgetReading();
      await afterwards.rereadTeaching();
    },
    onError: afterwards.failed,
  });
}
