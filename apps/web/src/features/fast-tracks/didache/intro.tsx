// "Start here": what the Didache is and when it was written, in the form every fast track follows.
import type { ReactNode } from 'react';
import { INTRO } from './study.ts';

export function Intro({ onBegin, offer }: { onBegin: () => void; offer: ReactNode }) {
  return (
    <section className="dd-intro didache-width" aria-labelledby="dd-what">
      <p className="dd-start">Start here</p>
      <h2 id="dd-what">{INTRO.title}</h2>
      <p className="dd-lead">{INTRO.lead}</p>
      {offer}
      <ol className="dd-chain">
        {INTRO.chain.map(([name, note]) => (
          <li key={name}>
            <b>{name}</b>
            <span>{note}</span>
          </li>
        ))}
      </ol>
      <div className="dd-columns">
        <div>
          <h3>Time line</h3>
          <ol className="dd-times">
            {INTRO.times.map(([when, what]) => (
              <li key={when}>
                <b>{when}</b>
                <span>{what}</span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3>What is in it</h3>
          {INTRO.contents.map(([name, note]) => (
            <p key={name} className="dd-part">
              <strong>{name}.</strong> {note}
            </p>
          ))}
          {INTRO.quotes.map((quote) => (
            <blockquote key={quote.text} className="call study">
              <p>“{quote.text}”</p>
              <footer className="from">{quote.from}</footer>
            </blockquote>
          ))}
        </div>
      </div>
      <p className="dd-fine">{INTRO.care}</p>
      <p className="dd-fine">{INTRO.sources}</p>
      <button type="button" className="button-primary" onClick={onBegin}>
        Begin the walk
      </button>
    </section>
  );
}
