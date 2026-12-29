// Corrects the two faults of "What Looks Wrong" (spec.md) in the books, as the owner accepted
// them on 2026-12-29. Run from the repository, after clean-markup.mjs:
//   node docs/specs/017-irenaeus/correct-faults.mjs
// No word of Irenaeus changes, and nothing changes when it is run again.
//
// 1. III.18.1 loses the "1. " that repeats its number, and III.22.2, which ran on inside
//    III.22.1, becomes a passage of its own. Note markers keep their places in the text.
// 2. Book V's Bible note 43 links 1 Corinthians 2:14 and 3:1, with the same words.
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const BOOKS = new URL(
  '../../../apps/web/src/features/fast-tracks/irenaeus/books/',
  import.meta.url,
);

function correct(n, change) {
  const file = new URL(`book-${n}.json`, BOOKS);
  const book = JSON.parse(readFileSync(file, 'utf8'));
  change(book);
  writeFileSync(file, JSON.stringify(book));
}

/** A passage from one place in its text on, with the markers moved with the words. */
const from = ({ text, marks }, start, n) => ({
  n,
  text: text.slice(start),
  marks: marks.map(([at, ...rest]) => [Math.max(0, at - start), ...rest]),
});

correct(3, (book) => {
  const passagesOf = (c) => book.chapters.find((chapter) => chapter.n === c).s;

  const eighteen = passagesOf(18);
  if (eighteen[0].text.startsWith('1. ')) eighteen[0] = from(eighteen[0], 3, 1);

  const twentyTwo = passagesOf(22);
  const one = twentyTwo[0];
  const number = '\n2. ';
  const cut = one.text.indexOf(number);
  if (cut >= 0) {
    const two = from(one, cut + number.length, 2);
    // A marker between the number and its point belongs to the new passage.
    two.marks = two.marks.filter((_, index) => one.marks[index][0] > cut);
    one.marks = one.marks.filter(([at]) => at <= cut);
    one.text = one.text.slice(0, cut);
    twentyTwo.splice(1, 0, two);
  }
});

correct(5, (book) => {
  const link = (verse, c) => ({
    t: `1 Cor. ${c === 2 ? 'ii' : 'iii'}. ${verse}`,
    b: '1 Corinthians',
    c,
    v: verse,
  });
  book.refs['43'] = [link('14', 2), ', ', link('1', 3), ', etc.'];
});
