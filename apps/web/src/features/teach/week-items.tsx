// The texts and documents of a week, to prepare: read in place, and written in place.
import {
  FILE_MAX_BYTES,
  MAX_SECTION_ITEMS,
  TITLE_MAX_LENGTH,
  fileTypeOf,
  type Item,
  type Section,
  type Week,
} from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { askAgainWith, getWeek, type CoursePlace } from '../courses/api.ts';
import { TextReader } from '../courses/text-reader.tsx';
import { documentKind } from '../courses/words.ts';
import { ApiError, SignInRequiredError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { Action, useFocusBack } from './action.tsx';
import { Failure } from './failure.tsx';
import { moved } from './moved.ts';
import { TextForm } from './text-form.tsx';
import { useAddDocument, useAddText, useSaveText, type Outline } from './use-changes.ts';

interface Props {
  place: CoursePlace;
  outline: Outline;
  week: Section;
  say: (message: string) => void;
  /** Moves the keyboard, because the button that was pressed is gone with the item. */
  onDeleted: () => void;
}

/** A text's words, with links to the pictures of the week's texts. */
type SavedText = Week['texts'][string] & Pick<Week, 'pictures'> & { askAgain: () => void };
type NamedItems = { id: string; title: string }[];

/** "Add a document": chooses a file and sends it at once. */
function AddDocument({ place, sectionId }: { place: CoursePlace; sectionId: string }) {
  const adding = useAddDocument(place, sectionId);
  const chooser = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<string>();

  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // So that the same file can be chosen again.
    event.target.value = '';
    setRefused(undefined);
    adding.reset();
    if (!file) return;
    if (!fileTypeOf(file.name)) setRefused('Only PDF and Word (.docx) files can be added.');
    else if (file.size > FILE_MAX_BYTES) setRefused('This file is larger than 10 MB.');
    else if (file.size > 0) adding.mutate(file);
    else setRefused('The file was not added. Try again.');
  }

  const code = adding.error instanceof ApiError ? adding.error.code : undefined;
  return (
    <>
      <button type="button" disabled={adding.isPending} onClick={() => chooser.current?.click()}>
        Add a document
      </button>
      <input
        ref={chooser}
        type="file"
        hidden
        tabIndex={-1}
        aria-hidden="true"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={chosen}
      />
      <span className="muted">PDF or Word (.docx), up to 10 MB.</span>
      {adding.isPending && <p role="status">Uploading…</p>}
      {refused && <p role="alert">{refused}</p>}
      {adding.error &&
        !(adding.error instanceof SignInRequiredError) &&
        (code === 'conflict' || code === 'too_large' ? (
          <Failure error={adding.error} of="weeks" />
        ) : code === 'not_accepted' ? (
          <p role="alert">Only PDF and Word (.docx) files can be added.</p>
        ) : (
          <p role="alert">The file was not added. Try again.{referenceOf(adding.error)}</p>
        ))}
    </>
  );
}

function AddItems({ place, week, say }: Props) {
  const [writing, setWriting] = useState(false);
  const adding = useAddText(place, week.id);
  const addButton = useFocusBack(writing);

  function saved() {
    setWriting(false);
    say('Saved.');
  }

  if (writing) {
    return (
      <div className="week-item">
        <TextForm
          place={place}
          withTitle
          saving={adding.isPending}
          error={adding.error}
          onSave={(title, body) => adding.mutate({ title, body }, { onSuccess: saved })}
          onCancel={() => {
            adding.reset();
            setWriting(false);
          }}
        />
      </div>
    );
  }
  return (
    <div className="week-item course-actions">
      {week.items.length >= MAX_SECTION_ITEMS ? (
        <p className="muted">A week can hold at most {MAX_SECTION_ITEMS} items.</p>
      ) : (
        <>
          <button ref={addButton} type="button" onClick={() => setWriting(true)}>
            Add text
          </button>
          <AddDocument place={place} sectionId={week.id} />
        </>
      )}
    </div>
  );
}

function RenameForm(props: {
  title: string;
  onSave: (title: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(props.title);
  function save(event: FormEvent) {
    event.preventDefault();
    if (title.trim()) props.onSave(title.trim());
  }
  return (
    <form className="course-actions" onSubmit={save}>
      <input
        aria-label="Title"
        autoFocus
        maxLength={TITLE_MAX_LENGTH}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <button type="submit">Save</button>
      <button type="button" onClick={props.onCancel}>
        Cancel
      </button>
    </form>
  );
}

/** Writes over a text from the version that was shown when the editor was opened. */
function EditText(props: {
  place: CoursePlace;
  itemId: string;
  text: SavedText;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { place, itemId, onSaved, onCancel } = props;
  const [start] = useState(props.text);
  const save = useSaveText(place, itemId);
  return (
    <TextForm
      place={place}
      pictures={props.text.pictures}
      askAgain={props.text.askAgain}
      withTitle={false}
      initial={start.body}
      saving={save.isPending}
      error={save.error}
      onSave={(_, body) => save.mutate({ version: start.version, body }, { onSuccess: onSaved })}
      onCancel={onCancel}
    />
  );
}

function ItemActions(
  props: Props & { item: Item; text: SavedText | undefined; onEdit(): void; onRename(): void },
) {
  const { outline, week, item, text, onEdit, onRename, onDeleted } = props;
  const at = week.items.findIndex((one) => one.id === item.id);
  const change = (make: (items: NamedItems) => NamedItems, done?: () => void) =>
    changeItems(outline, week, make, done);
  return (
    <>
      {text && (
        <Action label={`Edit ${item.title}`} onClick={onEdit}>
          Edit
        </Action>
      )}
      <Action label={`Rename ${item.title}`} onClick={onRename}>
        Rename
      </Action>
      <Action
        label={`Move up ${item.title}`}
        unavailable={at === 0}
        onClick={() => change((items) => moved(items, at, -1))}
      >
        Move up
      </Action>
      <Action
        label={`Move down ${item.title}`}
        unavailable={at === week.items.length - 1}
        onClick={() => change((items) => moved(items, at, 1))}
      >
        Move down
      </Action>
      <Action
        label={`Delete ${item.title}`}
        onClick={() => {
          if (confirm('Delete this item? This cannot be undone.')) {
            change((items) => items.filter((one) => one.id !== item.id), onDeleted);
          }
        }}
      >
        Delete
      </Action>
    </>
  );
}

/** Saves the outline with one week's items changed. */
function changeItems(
  outline: Outline,
  week: Section,
  make: (items: NamedItems) => NamedItems,
  done?: () => void,
) {
  outline.change(
    (now) => ({
      ...now,
      sections: now.sections.map((one) =>
        one.id === week.id ? { ...one, items: make(one.items) } : one,
      ),
    }),
    done,
  );
}

function ItemBlock(props: Props & { item: Item; text: SavedText | undefined }) {
  const { place, outline, week, say, item, text } = props;
  const [doing, setDoing] = useState<'renaming' | 'editing'>();
  const actions = useRef<HTMLDivElement>(null);
  const headingId = `item-${item.id}`;

  /** Puts the buttons back, with the keyboard on the first of them. */
  function finish() {
    setDoing(undefined);
    requestAnimationFrame(() => actions.current?.querySelector('button')?.focus());
  }

  return (
    <section className="week-item" aria-labelledby={headingId}>
      <div className="week-item-top">
        {item.kind === 'text' ? (
          <h2 id={headingId} className="course-title">
            {item.title}
          </h2>
        ) : (
          <span className="muted">Document</span>
        )}
        {outline.course.mayEdit && !doing && (
          <div className="quiet-actions" ref={actions}>
            <ItemActions
              {...props}
              onEdit={() => setDoing('editing')}
              onRename={() => setDoing('renaming')}
            />
          </div>
        )}
      </div>
      {doing === 'renaming' && (
        <RenameForm
          title={item.title}
          onCancel={finish}
          onSave={(title) =>
            changeItems(
              outline,
              week,
              (items) => items.map((one) => (one.id === item.id ? { ...one, title } : one)),
              finish,
            )
          }
        />
      )}
      {item.kind === 'document' && (
        <div className="document-row">
          <span className="document-mark" aria-hidden="true">
            {item.fileType === 'pdf' ? 'PDF' : 'Word'}
          </span>
          <div>
            <Link
              id={headingId}
              to="/teach/$classId/$yearId/items/$itemId"
              params={{ classId: place.classId, yearId: place.yearId, itemId: item.id }}
              className="course-title"
            >
              {item.title}
            </Link>
            <p className="muted">{documentKind(item)}</p>
          </div>
        </div>
      )}
      {text && doing === 'editing' && (
        <EditText
          place={place}
          itemId={item.id}
          text={text}
          onCancel={finish}
          onSaved={() => {
            finish();
            say('Saved.');
          }}
        />
      )}
      {text && doing !== 'editing' && (
        <TextReader body={text.body} pictures={text.pictures} askAgain={text.askAgain} />
      )}
    </section>
  );
}

export function WeekItems(props: Props) {
  const { place, outline, week } = props;
  const content = useQuery({
    queryKey: ['teach-week', place.classId, place.yearId, week.id],
    queryFn: () => getWeek(place, week.id, true),
    enabled: week.items.some((item) => item.kind === 'text'),
  });
  const askAgain = askAgainWith(content);
  function textOf({ id }: Item): SavedText | undefined {
    const text = content.data?.texts[id];
    return text && { ...text, pictures: content.data!.pictures, askAgain };
  }
  return (
    <>
      {week.items.length === 0 && (
        <p className="muted">
          This week is empty. Add a text for what to do and read, or a document to share.
        </p>
      )}
      {content.error && (
        <p role="alert">The week could not be loaded.{referenceOf(content.error)}</p>
      )}
      {content.isLoading && <p className="muted">Loading…</p>}
      {week.items.map((item) => (
        <ItemBlock key={item.id} {...props} item={item} text={textOf(item)} />
      ))}
      {outline.course.mayEdit && <AddItems {...props} />}
    </>
  );
}
