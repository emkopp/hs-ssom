// "Start here": who Irenaeus was and when, in the words of the study data.
import type { ReactNode } from 'react';
import { STUDY } from './study.ts';

export function Intro({ onBegin, offer }: { onBegin: () => void; offer: ReactNode }) {
  const { intro } = STUDY;
  return (
    <section className="ir-intro ir-width" aria-labelledby="ir-who">
      <p className="ir-start">Start here</p>
      <h2 id="ir-who">{intro.title}</h2>
      <p className="ir-lead">{intro.lead}</p>
      {offer}
      <ol className="ir-chain">
        {intro.chain.map(([name, note]) => (
          <li key={name}>
            <b>{name}</b>
            <span>{note}</span>
          </li>
        ))}
      </ol>
      <div className="ir-columns">
        <div>
          <h3>Time line</h3>
          <ol className="ir-times">
            {intro.times.map(([when, what]) => (
              <li key={when}>
                <b>{when}</b>
                <span>{what}</span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3>What he wrote</h3>
          {intro.works.map(([name, note]) => (
            <p key={name} className="ir-work">
              <strong>{name}.</strong> {note}
            </p>
          ))}
          {intro.quotes.map((quote) => (
            <blockquote key={quote.text} className="ir-call ir-study">
              <p>“{quote.text}”</p>
              <footer className="ir-from">{quote.from}</footer>
            </blockquote>
          ))}
        </div>
      </div>
      <p className="ir-fine">{intro.care}</p>
      <p className="ir-fine">{intro.sources}</p>
      <button type="button" className="button-primary" onClick={onBegin}>
        Begin the walk
      </button>
    </section>
  );
}
