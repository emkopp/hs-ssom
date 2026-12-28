// The topic notes beside a chapter, with their class study quotations and "Read with care".
import { RefList } from './bible-link.tsx';
import { TOPICS, type Topic } from './study.ts';

export const topicsAt = (c: number) =>
  TOPICS.filter((topic) => topic.where.some(([chapter]) => chapter === c));

function TopicNote({ topic }: { topic: Topic }) {
  return (
    <section>
      <h3>{topic.name}</h3>
      <p>{topic.answer}</p>
      {topic.research.map((quotation) => (
        <aside key={quotation.text} className="call study">
          <h4>From class study</h4>
          {quotation.about && <p className="about">{quotation.about}</p>}
          <p>{quotation.text}</p>
          <p className="from">{quotation.from}</p>
        </aside>
      ))}
      {topic.differ && (
        <aside className="call differ">
          <h4>Read with care</h4>
          <p>{topic.differ}</p>
          <RefList refs={(topic.bible ?? []).map(([b, c, v]) => ({ b, c, v }))} />
        </aside>
      )}
    </section>
  );
}

export function TopicNotes({ c }: { c: number }) {
  const topics = topicsAt(c);
  return (
    <div className="side">
      {topics.map((topic) => (
        <TopicNote key={topic.id} topic={topic} />
      ))}
      {topics.length === 0 && (
        <section>
          <h3>A short stop</h3>
          <p>There is no topic note on this chapter yet.</p>
        </section>
      )}
    </div>
  );
}
