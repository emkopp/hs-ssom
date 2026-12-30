// "Your links" on Your account: the choice to keep them private, and four addresses
// (docs/specs/023-account-and-navigation/contracts/screens.md "Part 2: The Links"). Someone not
// approved can remove the links from before. A support view only looks, and is told nothing
// that would give away the choice.
import {
  linkAddress,
  LINK_NAMES,
  LINK_SERVICES,
  type LinkService,
  type Me,
  type OwnLinks,
  type ProfileLinks,
} from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Keep } from '../../ui/keep.tsx';
import { LinkList } from '../../ui/link-list.tsx';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getLinks, removeOwnLink, saveLinks, setLinksPrivate } from './api.ts';
import { ME_KEY } from './use-me.ts';
import '../../styles/account-part.css';

// Under the account's key, so that they go and are read again with the account.
const KEY = [...ME_KEY, 'links'];

const A_PAGE: Record<LinkService, string> = {
  facebook: 'a Facebook page',
  x: 'an X page',
  linkedin: 'a LinkedIn page',
  instagram: 'an Instagram page',
};
const SHORT: Record<LinkService, string> = { ...LINK_NAMES, x: 'X' };

const failure = (error: Error | null) =>
  error && !(error instanceof SignInRequiredError) ? error : undefined;

function PrivateBox({ auth, checked }: { auth: NotesAuth; checked: boolean }) {
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: (value: boolean) => setLinksPrivate(auth, value, crypto.randomUUID()),
    // Only the choice. A new version of the links would let the fields, which may show older
    // ones, be saved over them.
    onSuccess: (answer) =>
      queryClient.setQueryData<OwnLinks>(
        KEY,
        (held) => held && { ...held, private: answer.private },
      ),
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
    },
  });
  const error = failure(send.error);
  return (
    <>
      <Keep
        label="Keep my links private"
        checked={send.isPending ? send.variables : checked}
        onChange={(value) => {
          if (!send.isPending) send.mutate(value);
        }}
        note={
          send.isPending
            ? 'Saving…'
            : checked
              ? 'Only you can see your links on this site.'
              : 'Administrators and support staff can see your links too.'
        }
      />
      {error && <p role="alert">Your choice was not saved. Try again.{referenceOf(error)}</p>}
    </>
  );
}

type Fields = Record<LinkService, string>;
const fieldsOf = (links: ProfileLinks): Fields => ({
  facebook: links.facebook ?? '',
  x: links.x ?? '',
  linkedin: links.linkedin ?? '',
  instagram: links.instagram ?? '',
});

function LinksForm({ auth, data }: { auth: NotesAuth; data: OwnLinks }) {
  const queryClient = useQueryClient();
  // What the fields began with. Saving names its version, so that links that were changed
  // somewhere else are not written over.
  const [seed, setSeed] = useState(data);
  const [typed, setTyped] = useState(() => fieldsOf(data.links));
  const [wrong, setWrong] = useState<LinkService[]>([]);
  const inputs = useRef(new Map<LinkService, HTMLInputElement>());
  // One key for each thing sent, reused when the same is tried again.
  const submission = useRef<{ body: string; key: string }>(undefined);
  const send = useMutation({
    mutationFn: (body: Parameters<typeof saveLinks>[1]) => {
      const json = JSON.stringify(body);
      if (submission.current?.body !== json) {
        submission.current = { body: json, key: crypto.randomUUID() };
      }
      return saveLinks(auth, body, submission.current.key);
    },
    onSuccess(answer) {
      queryClient.setQueryData(KEY, answer);
      setSeed(answer);
      setTyped(fieldsOf(answer.links));
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
    },
  });

  // Newer links replace the fields only while nothing has been typed in them.
  const before = fieldsOf(seed.links);
  const untouched = LINK_SERVICES.every((service) => typed[service] === before[service]);
  if (untouched && data.version !== seed.version) {
    setSeed(data);
    setTyped(fieldsOf(data.links));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (send.isPending) return;
    const refused = LINK_SERVICES.filter(
      (service) => typed[service].trim() && !linkAddress(service, typed[service]),
    );
    setWrong(refused);
    send.reset();
    if (refused[0]) return inputs.current.get(refused[0])?.focus();
    send.mutate({ links: typed, private: data.private, version: seed.version });
  }

  const error = failure(send.error);
  return (
    <form onSubmit={submit} noValidate>
      {LINK_SERVICES.map((service) => (
        <div key={service}>
          <label>
            {LINK_NAMES[service]}
            <input
              ref={(node) => {
                if (node) inputs.current.set(service, node);
              }}
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={typed[service]}
              aria-invalid={wrong.includes(service)}
              aria-describedby={wrong.includes(service) ? `${service}-problem` : undefined}
              onChange={(event) => {
                setTyped({ ...typed, [service]: event.target.value });
                setWrong(wrong.filter((one) => one !== service));
                if (send.isSuccess) send.reset();
              }}
            />
          </label>
          {wrong.includes(service) && (
            <p role="alert" id={`${service}-problem`}>
              This is not the address of {A_PAGE[service]}. Copy it from your page there.
            </p>
          )}
          {data.links[service] && (
            <p>
              <a href={data.links[service]} target="_blank" rel="noopener noreferrer">
                Open your {SHORT[service]} page
              </a>
            </p>
          )}
        </div>
      ))}
      {/* Not "disabled": that would take the focus from the button. */}
      <button type="submit" className="button-primary" aria-disabled={send.isPending}>
        {send.isPending ? 'Saving…' : 'Save links'}
      </button>
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">{send.isSuccess ? 'Your links are saved.' : ''}</p>
      {error &&
        (error instanceof ApiError && error.code === 'conflict' ? (
          <p role="alert">
            Your links were changed somewhere else. Nothing was saved. Load the page again to see
            them.
          </p>
        ) : (
          <p role="alert">Your links were not saved. Try again.{referenceOf(error)}</p>
        ))}
    </form>
  );
}

/** For someone who is not approved: what there is, and a way to remove it. */
function Removable(props: {
  auth: NotesAuth;
  links: ProfileLinks;
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const { auth, links, heading } = props;
  const queryClient = useQueryClient();
  const keys = useRef(new Map<LinkService, string>());
  const send = useMutation({
    mutationFn: (service: LinkService) => {
      const key = keys.current.get(service) ?? crypto.randomUUID();
      keys.current.set(service, key);
      return removeOwnLink(auth, service, key);
    },
    onSuccess(_nothing, service) {
      keys.current.delete(service);
      queryClient.setQueryData<OwnLinks>(KEY, (held) => {
        if (!held) return held;
        const rest = { ...held.links };
        delete rest[service];
        return { ...held, links: rest };
      });
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
    },
  });
  // What was pressed is gone with the link.
  useEffect(() => {
    if (send.isSuccess) heading.current?.focus();
  }, [send.isSuccess, send.submittedAt, heading]);
  const error = failure(send.error);
  return (
    <>
      <LinkList
        links={links}
        action={(service) => (
          <button
            type="button"
            aria-label={`Remove ${SHORT[service]} link`}
            disabled={send.isPending}
            onClick={() => send.mutate(service)}
          >
            Remove
          </button>
        )}
      />
      <p role="status">{send.isSuccess ? 'Your link was removed.' : ''}</p>
      {error && <p role="alert">Your links were not saved. Try again.{referenceOf(error)}</p>}
    </>
  );
}

export function YourLinks({ auth, account }: { auth: NotesAuth; account: Me }) {
  const query = useQuery({ queryKey: KEY, queryFn: () => getLinks(auth) });
  const heading = useRef<HTMLHeadingElement>(null);
  const viewing = account.session !== undefined;
  const approved = account.status === 'approved';
  // A role that is viewed has no person, and so no links.
  const data = account.session?.role ? { links: {} } : query.data;
  const own = query.data && 'private' in query.data ? query.data : undefined;
  const any = data !== undefined && Object.keys(data.links).length > 0;
  // Kept after the last one is removed, so that what happened is said.
  const [had, setHad] = useState(false);
  if (any && !had) setHad(true);
  if (!viewing && !approved && !had && !any && !query.error) return null;

  return (
    <section className="account-part" aria-labelledby="your-links">
      <h2 id="your-links" ref={heading} tabIndex={-1}>
        Your links
      </h2>
      {viewing && data ? (
        any ? (
          <LinkList links={data.links} />
        ) : (
          <p className="muted">No links to show.</p>
        )
      ) : own ? (
        <>
          {approved && <p>All optional. Paste the address of each page.</p>}
          <PrivateBox auth={auth} checked={own.private} />
          {approved ? (
            <LinksForm auth={auth} data={own} />
          ) : (
            <Removable auth={auth} links={own.links} heading={heading} />
          )}
        </>
      ) : query.error ? (
        <>
          <p role="alert">Your links could not be loaded.{referenceOf(query.error)}</p>
          <button type="button" onClick={() => void query.refetch()}>
            Retry
          </button>
        </>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </section>
  );
}
