// The topic of a stop: its answer, any class study quotations, "Read with care", and "Compare".
import { RefList } from './bible-link.tsx';
import type { Topic } from './study.ts';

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
      {topic.differ && (
        <aside className="ir-call ir-differ">
          <h4>Read with care</h4>
          <p>{topic.differ}</p>
        </aside>
      )}
      {topic.bible.length > 0 && (
        <>
          <h4>Compare</h4>
          <RefList refs={topic.bible.map(([b, c, v]) => ({ b, c, v }))} />
        </>
      )}
    </div>
  );
}
