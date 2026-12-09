// One course: its sections in order. Those who may edit can add, rename, move, and delete
// them. Each change sends the whole outline with the version it was made from, so a change
// made meanwhile by someone else is refused rather than overwritten.
import {
  FILE_MAX_BYTES,
  MAX_SECTIONS,
  MAX_SECTION_ITEMS,
  TITLE_MAX_LENGTH,
  fileTypeOf,
  type Course,
  type Item,
  type SaveCourse,
  type Section,
  type TextBody,
} from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { addDocument, addText, getCourse, saveCourse, sendFile, startUpload } from './api.ts';
import { Failure } from './failure.tsx';
import { TextForm } from './text-form.tsx';
import './courses.css';

interface Props {
  auth: NotesAuth;
  classId: string;
  yearId: string;
}

/** A section as a change sends it: items by ID and title only. */
type Wanted = SaveCourse['sections'][number];
const wanted = ({ id, title, items }: Section): Wanted => ({
  id,
  title,
  items: items.map((item) => ({ id: item.id, title: item.title })),
});

function useSave({ auth, classId, yearId }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ['course', classId, yearId];
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: (change: SaveCourse) => {
      const id = JSON.stringify(change);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return saveCourse(auth, classId, yearId, change, key);
    },
    onSuccess(course) {
      keys.current.clear();
      queryClient.setQueryData(queryKey, course);
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      else if (error instanceof ApiError && error.code === 'conflict') {
        return queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

type Save = ReturnType<typeof useSave>;

/** Adds a text to a section. The same key is used until it is saved, so a retry adds one. */
function useAddText({ auth, classId, yearId }: Props, sectionId: string, onAdded: () => void) {
  const queryClient = useQueryClient();
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: (text: { title: string; body: TextBody }) => {
      const id = JSON.stringify(text);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return addText(auth, classId, yearId, sectionId, text, key);
    },
    async onSuccess() {
      keys.current.clear();
      await queryClient.invalidateQueries({ queryKey: ['course', classId, yearId] });
      onAdded();
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      else if (error instanceof ApiError && error.code === 'conflict') {
        return queryClient.invalidateQueries({ queryKey: ['course', classId, yearId] });
      }
    },
  });
}

/** A document's title starts as its file name, without the ending that says its kind. */
function titleOf(fileName: string): string {
  const name = fileName
    .replace(/\.[A-Za-z0-9]+$/, '')
    .replace(/[\p{Cc}\p{Surrogate}]/gu, '')
    .trim();
  return [...name].slice(0, TITLE_MAX_LENGTH).join('').trim() || 'Document';
}

/**
 * Sends a file to a section: asks for a signed form, sends the file straight to storage, and
 * then asks for it to be added. The same keys are used for the same file until it is added,
 * so trying again after a failure cannot add it twice.
 */
function useAddDocument({ auth, classId, yearId }: Props, sectionId: string) {
  const queryClient = useQueryClient();
  const keys = useRef(new Map<string, { upload: string; add: string }>());
  return useMutation({
    mutationFn: async (file: File) => {
      const id = `${file.name}
${file.size}
${file.lastModified}`;
      const held = keys.current.get(id) ?? {
        upload: crypto.randomUUID(),
        add: crypto.randomUUID(),
      };
      keys.current.set(id, held);
      const form = await startUpload(
        auth,
        classId,
        yearId,
        sectionId,
        { fileName: file.name, size: file.size },
        held.upload,
      );
      await sendFile(form, file);
      return addDocument(
        auth,
        classId,
        yearId,
        sectionId,
        { uploadId: form.uploadId, title: titleOf(file.name) },
        held.add,
      );
    },
    async onSuccess() {
      keys.current.clear();
      await queryClient.invalidateQueries({ queryKey: ['course', classId, yearId] });
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      else if (error instanceof ApiError && error.code === 'conflict') {
        return queryClient.invalidateQueries({ queryKey: ['course', classId, yearId] });
      }
    },
  });
}

/** "Add a document": chooses a file and sends it at once. */
function AddDocument({ page, sectionId }: { page: Props; sectionId: string }) {
  const adding = useAddDocument(page, sectionId);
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
        (code === 'conflict' ? (
          <Failure error={adding.error} of="course" />
        ) : code === 'not_accepted' ? (
          <p role="alert">Only PDF and Word (.docx) files can be added.</p>
        ) : (
          <p role="alert">The file was not added. Try again.{referenceOf(adding.error)}</p>
        ))}
    </>
  );
}

interface Where {
  classId: string;
  yearId: string;
}

function ItemRow(props: {
  item: Item;
  place: number;
  count: number;
  section: Section;
  course: Course;
  save: Save;
  where: Where;
}) {
  const { item, place, count, section, course, save, where } = props;
  const [title, setTitle] = useState<string>();

  /** The outline with this section's items changed. */
  const change = (items: Wanted['items'], onSuccess?: () => void) =>
    save.mutate(
      {
        version: course.version,
        sections: course.sections.map((one) =>
          one.id === section.id ? { ...wanted(one), items } : wanted(one),
        ),
      },
      { onSuccess },
    );
  const items = () => wanted(section).items;

  function move(by: -1 | 1) {
    const next = items();
    const [moved] = next.splice(place, 1);
    if (!moved) return;
    next.splice(place + by, 0, moved);
    change(next);
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    const name = title?.trim();
    if (!name || save.isPending) return;
    change(
      items().map((one) => (one.id === item.id ? { ...one, title: name } : one)),
      () => setTitle(undefined),
    );
  }

  return (
    <li>
      {title === undefined ? (
        <>
          <Link
            to="/courses/$classId/$yearId/items/$itemId"
            params={{ ...where, itemId: item.id }}
            className="course-title"
          >
            {item.title}
          </Link>
          {item.kind === 'document' && (
            <span className="muted">{item.fileType === 'pdf' ? 'PDF' : 'Word document'}</span>
          )}
          {course.mayEdit && (
            <span className="course-actions">
              <button
                type="button"
                aria-label={`Rename ${item.title}`}
                disabled={save.isPending}
                onClick={() => setTitle(item.title)}
              >
                Rename
              </button>
              <button
                type="button"
                aria-label={`Move up ${item.title}`}
                disabled={save.isPending || place === 0}
                onClick={() => move(-1)}
              >
                Move up
              </button>
              <button
                type="button"
                aria-label={`Move down ${item.title}`}
                disabled={save.isPending || place === count - 1}
                onClick={() => move(1)}
              >
                Move down
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.title}`}
                disabled={save.isPending}
                onClick={() => {
                  if (confirm('Delete this item? This cannot be undone.')) {
                    change(items().filter((one) => one.id !== item.id));
                  }
                }}
              >
                Delete
              </button>
            </span>
          )}
        </>
      ) : (
        <form className="course-actions" onSubmit={rename}>
          <input
            aria-label="Title"
            maxLength={TITLE_MAX_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" disabled={save.isPending}>
            Save
          </button>
          <button type="button" onClick={() => setTitle(undefined)}>
            Cancel
          </button>
        </form>
      )}
    </li>
  );
}

function SectionCard(props: {
  section: Section;
  index: number;
  course: Course;
  save: Save;
  page: Props;
}) {
  const { section, index, course, save, page } = props;
  const [name, setName] = useState<string>();
  const [writing, setWriting] = useState(false);
  const adding = useAddText(page, section.id, () => setWriting(false));
  const headingId = `section-${section.id}`;
  const where = { classId: page.classId, yearId: page.yearId };

  const send = (sections: Wanted[], onSuccess?: () => void) =>
    save.mutate({ version: course.version, sections }, { onSuccess });
  const all = () => course.sections.map(wanted);

  function move(by: -1 | 1) {
    const sections = all();
    const [moved] = sections.splice(index, 1);
    if (!moved) return;
    sections.splice(index + by, 0, moved);
    send(sections);
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    const title = name?.trim();
    if (!title || save.isPending) return;
    send(
      all().map((one) => (one.id === section.id ? { ...one, title } : one)),
      () => setName(undefined),
    );
  }

  return (
    <section className="card" aria-labelledby={headingId}>
      <h2 id={headingId} className="course-title">
        {section.title}
      </h2>
      {section.items.length === 0 ? (
        <p className="muted">This section is empty.</p>
      ) : (
        <ul className="course-items">
          {section.items.map((item, place) => (
            <ItemRow
              key={item.id}
              item={item}
              place={place}
              count={section.items.length}
              section={section}
              course={course}
              save={save}
              where={where}
            />
          ))}
        </ul>
      )}
      {course.mayEdit && writing && (
        <TextForm
          withTitle
          saving={adding.isPending}
          error={adding.error}
          onSave={(title, body) => adding.mutate({ title, body })}
          onCancel={() => {
            adding.reset();
            setWriting(false);
          }}
        />
      )}
      {course.mayEdit &&
        !writing &&
        (section.items.length >= MAX_SECTION_ITEMS ? (
          <p className="muted">A section can hold at most {MAX_SECTION_ITEMS} items.</p>
        ) : (
          <div className="course-actions">
            <button type="button" onClick={() => setWriting(true)}>
              Add text
            </button>
            <AddDocument page={page} sectionId={section.id} />
          </div>
        ))}
      {course.mayEdit &&
        (name === undefined ? (
          <div className="course-actions">
            <button type="button" disabled={save.isPending} onClick={() => setName(section.title)}>
              Rename
            </button>
            <button type="button" disabled={save.isPending || index === 0} onClick={() => move(-1)}>
              Move up
            </button>
            <button
              type="button"
              disabled={save.isPending || index === course.sections.length - 1}
              onClick={() => move(1)}
            >
              Move down
            </button>
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => {
                if (confirm('Delete this section and everything in it? This cannot be undone.')) {
                  send(all().filter((one) => one.id !== section.id));
                }
              }}
            >
              Delete
            </button>
          </div>
        ) : (
          <form className="course-actions" onSubmit={rename}>
            <input
              aria-label="Section name"
              maxLength={TITLE_MAX_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" disabled={save.isPending}>
              Save
            </button>
            <button type="button" onClick={() => setName(undefined)}>
              Cancel
            </button>
          </form>
        ))}
    </section>
  );
}

function AddSection({ course, save }: { course: Course; save: Save }) {
  const [name, setName] = useState('');
  // Kept until the section is saved, so a second try cannot add it twice.
  const id = useRef<string>(undefined);

  function add(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title || save.isPending) return;
    id.current ??= crypto.randomUUID();
    save.mutate(
      {
        version: course.version,
        sections: [...course.sections.map(wanted), { id: id.current, title, items: [] }],
      },
      {
        onSuccess: () => {
          id.current = undefined;
          setName('');
        },
      },
    );
  }

  if (course.sections.length >= MAX_SECTIONS) {
    return <p className="muted">A course can have at most {MAX_SECTIONS} sections.</p>;
  }
  return (
    <form className="course-actions" onSubmit={add}>
      <input
        aria-label="Add a section"
        placeholder="Add a section"
        maxLength={TITLE_MAX_LENGTH}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          id.current = undefined;
        }}
      />
      <button type="submit" disabled={save.isPending}>
        Add
      </button>
    </form>
  );
}

export function CoursePage(props: Props) {
  const { auth, classId, yearId } = props;
  const query = useQuery({
    queryKey: ['course', classId, yearId],
    queryFn: () => getCourse(auth, classId, yearId),
  });
  const save = useSave(props);
  const course = query.data;

  if (query.error instanceof ApiError && query.error.code === 'forbidden') {
    return (
      <>
        <h1>Courses</h1>
        <p>You do not have access to this page.</p>
      </>
    );
  }
  if (!course) {
    return (
      <>
        <h1>Courses</h1>
        {query.error ? (
          <p role="alert">The course could not be loaded.{referenceOf(query.error)}</p>
        ) : (
          <p className="muted">Loading the course…</p>
        )}
      </>
    );
  }
  return (
    <>
      <h1 className="course-title">
        {course.className} · {course.yearName}
      </h1>
      <Failure error={save.error} of="course" />
      {course.sections.length === 0 && <p className="muted">This course has no sections yet.</p>}
      {course.sections.map((section, index) => (
        <SectionCard
          key={section.id}
          section={section}
          index={index}
          course={course}
          save={save}
          page={props}
        />
      ))}
      {course.mayEdit && <AddSection course={course} save={save} />}
    </>
  );
}
