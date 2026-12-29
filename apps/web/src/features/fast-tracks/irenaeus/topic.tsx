// The topic of a stop: its answer, any class study quotations, "Read with care", and "Compare".
// A chapter without a topic may have the "Read with care" box alone, in the same place.
import { RefList } from './bible-link.tsx';
import type { Topic } from './study.ts';

/** The box. Where it stands alone, its title is the first below the chapter's heading. */
function Care({ text, alone }: { text: string; alone?: boolean }) {
  const Title = alone ? 'h3' : 'h4';
  return (
    <aside className="ir-call ir-differ">
      <Title>Read with care</Title>
      <p>{text}</p>
    </aside>
  );
}

export function CareNotes({ text }: { text: string }) {
  return (
    <div className="ir-side">
      <Care text={text} alone />
    </div>
  );
}

export function TopicNotes({ topic }: { topic: Topic }) {
  return (
    <div className="ir-side">
      <h3>{topic.name}</h3>
      <p>{topic.answer}</p>
      {topic.research.map((quotation) => (
        <aside key={quotation.text} className="ir-call ir-study">
          <h4>From class study</h4>
          <p>{quotation.text}</p>
          <p className="ir-from">{quotation.from}</p>
        </aside>
      ))}
      {topic.differ && <Care text={topic.differ} />}
      {topic.bible.length > 0 && (
        <>
          <h4>Compare</h4>
          <RefList refs={topic.bible.map(([b, c, v]) => ({ b, c, v }))} />
        </>
      )}
    </div>
  );
}
