// The five books as they are in the repository, for the Irenaeus tests.
import type { Book } from '../src/features/fast-tracks/irenaeus/books.ts';

const files = import.meta.glob<string>('../src/features/fast-tracks/irenaeus/books/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Each book's file, Book I first. */
export const RAW_BOOKS: readonly string[] = Object.keys(files)
  .sort()
  .map((path) => files[path]!);

export const BOOKS: readonly Book[] = RAW_BOOKS.map((raw) => JSON.parse(raw) as Book);
