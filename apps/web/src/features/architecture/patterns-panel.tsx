// The design patterns that apply to a diagram, grouped by grade. Patterns that do not apply
// are not listed. Choosing one shows its places in the diagram, numbered as here.
import { STATUS_ORDER } from './patterns.ts';
import type { GradedList, GradedPattern, Status } from './types.ts';

const STATUS_NAMES: Record<Status, string> = {
  implemented: 'Implemented',
  implied: 'Implied',
  opportunity: 'Opportunity',
  na: 'Not applicable',
};

const applies = (pattern: GradedPattern) => pattern.assessment.status !== 'na';

/** Whether any of the pattern's places has to do with this part. */
const touches = (pattern: GradedPattern, part: string) =>
  (pattern.assessment.sites ?? []).some(
    (site) =>
      site.mark === part ||
      (site.nodes ?? []).includes(part) ||
      (site.edges ?? []).some((flow) => flow.split('>').includes(part)),
  );

function Details(props: {
  pattern: GradedPattern;
  publisher: string;
  onSite: (site: number | null) => void;
}) {
  const { pattern, publisher, onSite } = props;
  const { sites = [], note, check, derivedFrom, status } = pattern.assessment;
  return (
    <div className="arch-pattern-body">
      <p>{pattern.summary}</p>
      {sites.length > 0 && (
        <ol className="arch-sites">
          {sites.map((site, i) => (
            <li
              key={i}
              tabIndex={0}
              onMouseEnter={() => onSite(i)}
              onMouseLeave={() => onSite(null)}
              onFocus={() => onSite(i)}
              onBlur={() => onSite(null)}
            >
              <span className="arch-site-number">{i + 1}</span>
              <span>{site.text}</span>
            </li>
          ))}
        </ol>
      )}
      {note && (
        <p className="muted">
          <b>Assessment:</b> {note}
        </p>
      )}
      {derivedFrom && (
        <p className="muted">
          <b>Derived from:</b> {derivedFrom}
        </p>
      )}
      {check && (
        <p className="muted">
          <b>{status === 'opportunity' ? 'Next step:' : 'Validate:'}</b> {check}
        </p>
      )}
      <a href={pattern.url} target="_blank" rel="noopener">
        Guidance from {publisher}
      </a>
    </div>
  );
}

export function PatternsPanel(props: {
  lists: GradedList[];
  list: GradedList;
  onList: (id: string) => void;
  chosen: string | null;
  onChoose: (pattern: string) => void;
  onSite: (site: number | null) => void;
  /** A chosen part: only its patterns are listed. */
  part: { id: string; name: string; onClear: () => void } | null;
}) {
  const { lists, list, onList, chosen, onChoose, onSite, part } = props;
  const listed = list.patterns.filter(
    (pattern) => applies(pattern) && (!part || touches(pattern, part.id)),
  );

  return (
    <>
      <div className="arch-switch" role="group" aria-label="Pattern list">
        {lists.map((one) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={one.id === list.id}
            onClick={() => onList(one.id)}
          >
            {one.shortName} ({one.patterns.filter(applies).length})
          </button>
        ))}
      </div>
      {part && (
        <p className="arch-part">
          Shown for <b>{part.name}</b>{' '}
          <button type="button" onClick={part.onClear}>
            Clear
          </button>
        </p>
      )}
      {listed.length === 0 && <p className="muted">No patterns here.</p>}
      {STATUS_ORDER.map((status) => {
        const graded = listed.filter((pattern) => pattern.assessment.status === status);
        return (
          graded.length > 0 && (
            <section key={status} className={`arch-group arch-status-${status}`}>
              <h3>{STATUS_NAMES[status]}</h3>
              <ul>
                {graded.map((pattern) => (
                  <li key={pattern.id}>
                    <button
                      type="button"
                      className="arch-pattern-name"
                      aria-expanded={chosen === pattern.id}
                      onClick={() => onChoose(pattern.id)}
                    >
                      {pattern.name}
                    </button>
                    {chosen === pattern.id && (
                      <Details pattern={pattern} publisher={list.publisher} onSite={onSite} />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <p className="muted">
        Source:{' '}
        <a href={list.url} target="_blank" rel="noopener">
          {list.name}
        </a>
      </p>
    </>
  );
}
