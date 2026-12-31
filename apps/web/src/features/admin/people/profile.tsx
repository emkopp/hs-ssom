// A person's picture and links on their page in Admin. Those who may change things can remove
// them; nobody can add one for someone else
// (docs/specs/023-account-and-navigation/contracts/screens.md "One Person, in Admin").
import { LINK_NAMES, type LinkService, type PersonDetail } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, type RefObject } from 'react';
import { Face, usePicture } from '../../../ui/face.tsx';
import { initialsOf } from '../../../ui/initials.ts';
import { LinkList } from '../../../ui/link-list.tsx';
import { removePersonLink, removePersonPicture } from '../../account/api.ts';
import { ME_KEY } from '../../account/use-me.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../../notes/api.ts';
import { referenceOf } from '../../notes/reference.ts';
import '../../../styles/account-part.css';

/** One removal, with what is said about it. */
function useRemoval<T>(
  auth: NotesAuth,
  remove: (what: T, key: string) => Promise<void>,
  focusOn: RefObject<HTMLHeadingElement | null>,
) {
  const queryClient = useQueryClient();
  // One key for each removal, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<T, string>());
  return useMutation({
    mutationFn: (what: T) => {
      const key = keys.current.get(what) ?? crypto.randomUUID();
      keys.current.set(what, key);
      return remove(what, key);
    },
    // The change may be to the caller's own account.
    onSuccess: async (_nothing, what) => {
      keys.current.delete(what);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]);
      // What was pressed is gone.
      focusOn.current?.focus();
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      if (error instanceof ApiError && error.code === 'conflict') {
        void queryClient.invalidateQueries({ queryKey: ['admin'] });
      }
    },
  });
}

function Outcome({ done, error }: { done: string; error: Error | null }) {
  return (
    <>
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">{done}</p>
      {!error || error instanceof SignInRequiredError ? null : error instanceof ApiError &&
        error.code === 'conflict' ? (
        <p role="alert">This person was changed by someone else. The page has been refreshed.</p>
      ) : (
        <p role="alert">The change was not saved. Try again.{referenceOf(error)}</p>
      )}
    </>
  );
}

export function PersonHead(props: {
  auth: NotesAuth;
  person: PersonDetail;
  mayChange: boolean;
  /** Reads the person again, for a new link to the picture. */
  onRenewPicture: () => void;
}) {
  const { auth, person, mayChange } = props;
  const name = useRef<HTMLHeadingElement>(null);
  const picture = usePicture(person.picture?.url, props.onRenewPicture);
  const send = useRemoval<'picture'>(
    auth,
    (_what, key) => removePersonPicture(auth, person.userId, key),
    name,
  );
  return (
    <>
      <div className="picture-row">
        <Face letters={initialsOf(person.name)} picture={picture} size="page" />
        <div>
          <h1 className="person-name" ref={name} tabIndex={-1}>
            {person.name ?? person.email}
          </h1>
          <p className="applicant-detail">{person.email}</p>
          {mayChange && person.picture && (
            <button
              type="button"
              className="button-quiet"
              disabled={send.isPending}
              onClick={() => send.mutate('picture')}
            >
              Remove picture
            </button>
          )}
        </div>
      </div>
      <Outcome done={send.isSuccess ? 'The picture was removed.' : ''} error={send.error} />
    </>
  );
}

export function PersonLinks(props: { auth: NotesAuth; person: PersonDetail; mayChange: boolean }) {
  const { auth, person, mayChange } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const send = useRemoval<LinkService>(
    auth,
    (service, key) => removePersonLink(auth, person.userId, service, key),
    heading,
  );
  return (
    <section className="account-part" aria-labelledby="links-heading">
      <h2 id="links-heading" ref={heading} tabIndex={-1}>
        Links
      </h2>
      {/* Private links and no links look the same: the service sends neither. */}
      {person.links && Object.keys(person.links).length > 0 ? (
        <LinkList
          links={person.links}
          action={
            mayChange
              ? (service) => (
                  <button
                    type="button"
                    aria-label={`Remove ${service === 'x' ? 'X' : LINK_NAMES[service]} link`}
                    disabled={send.isPending}
                    onClick={() => send.mutate(service)}
                  >
                    Remove
                  </button>
                )
              : undefined
          }
        />
      ) : (
        <p className="muted">No links to show.</p>
      )}
      <Outcome done={send.isSuccess ? 'The link was removed.' : ''} error={send.error} />
    </section>
  );
}
