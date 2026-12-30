// "Your picture" on Your account: choose, see how it will look, save, and remove
// (docs/specs/023-account-and-navigation/contracts/screens.md "Your Picture, on Your
// Account"). Not for a support view. For an approved person, and for anyone with a picture
// from before, who can remove it.
import type { Me } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Face, usePicture } from '../../ui/face.tsx';
import { initialsOf } from '../../ui/initials.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { PICTURE_TYPES } from '../teach/redraw.ts';
import { removePicture, savePicture } from './api.ts';
import { squareOf, type Square } from './square.ts';
import { ME_KEY } from './use-me.ts';
import '../../styles/account-part.css';

/** A picture that was chosen. "before" is what was shown when it was saved. */
type Chosen = Square & { key: string; saved?: { before: string | undefined } };

const CHANGED = 'Your account was changed somewhere else. Nothing was saved. Try again.';

export function YourPicture({ auth, account }: { auth: NotesAuth; account: Me }) {
  const queryClient = useQueryClient();
  const approved = account.status === 'approved';
  const renew = useCallback(
    () =>
      void queryClient.refetchQueries({ queryKey: ME_KEY, exact: true }, { cancelRefetch: false }),
    [queryClient],
  );
  const picture = usePicture(account.picture?.url, renew);
  const [chosen, setChosen] = useState<Chosen>();
  const [preparing, setPreparing] = useState(false);
  const [fault, setFault] = useState<string>();
  const [done, setDone] = useState<'saved' | 'removed'>();
  const [focusOn, setFocusOn] = useState<'choose' | 'save' | 'heading'>();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const removalKey = useRef<string>(undefined);

  const refused = (error: Error) => {
    if (error instanceof SignInRequiredError) return auth.signIn();
    if (error instanceof ApiError && error.code === 'conflict') renew();
  };
  const save = useMutation({
    mutationFn: (sent: Chosen) => savePicture(auth, sent.jpeg, sent.key),
    onSuccess(saved, sent) {
      setChosen({ ...sent, saved: { before: picture.shown } });
      queryClient.setQueryData<Me>(ME_KEY, (held) => held && { ...held, picture: saved });
      setDone('saved');
      setFocusOn('choose');
    },
    onError: refused,
  });
  const remove = useMutation({
    mutationFn: () => {
      removalKey.current ??= crypto.randomUUID();
      return removePicture(auth, removalKey.current);
    },
    onSuccess() {
      removalKey.current = undefined;
      setChosen(undefined);
      queryClient.setQueryData<Me>(ME_KEY, (held) => {
        if (!held) return held;
        const rest = { ...held };
        delete rest.picture;
        return rest;
      });
      setDone('removed');
      setFocusOn(approved ? 'choose' : 'heading');
    },
    onError: refused,
  });

  // The panel's pencil leads here, also when the page is open already.
  const location = useRouterState({ select: (state) => state.location });
  const wanted = location.hash === 'your-picture';
  const visit = location.state.key;
  useEffect(() => {
    if (wanted) heading.current?.focus();
  }, [wanted, visit]);

  useEffect(() => {
    if (!focusOn) return;
    const target = { choose: chooseButton, save: saveButton, heading }[focusOn];
    target.current?.focus();
    setFocusOn(undefined);
  }, [focusOn]);

  const canvas = useCallback(
    (shown: HTMLCanvasElement | null) => {
      if (chosen) shown?.getContext('2d')?.drawImage(chosen.canvas, 0, 0, 256, 256);
    },
    [chosen],
  );

  // Kept after removing, so that what happened is said.
  if (!approved && !account.picture && done !== 'removed') return null;

  // The preview stays until the saved picture has loaded.
  const unsaved = chosen && !chosen.saved;
  const previewed =
    chosen && (unsaved || (picture.shown === chosen.saved!.before && !picture.failed));
  const busy = preparing || save.isPending || remove.isPending;

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // So that the same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    setFault(undefined);
    setDone(undefined);
    save.reset();
    remove.reset();
    setPreparing(true);
    const square = await squareOf(file);
    setPreparing(false);
    if ('problem' in square) return setFault(square.problem);
    setChosen({ ...square, key: crypto.randomUUID() });
    setFocusOn('save');
  }

  function cancel() {
    setChosen(undefined);
    save.reset();
    setFocusOn('choose');
  }

  const error = save.error ?? remove.error;
  const problem = fault
    ? fault
    : !error || error instanceof SignInRequiredError
      ? undefined
      : error instanceof ApiError && error.code === 'conflict'
        ? CHANGED
        : `The picture was not ${save.error ? 'saved' : 'removed'}. Try again.${referenceOf(error)}`;

  return (
    <section className="account-part" aria-labelledby="your-picture">
      <h2 id="your-picture" ref={heading} tabIndex={-1}>
        Your picture
      </h2>
      <div className="picture-row">
        <Face
          letters={initialsOf(account.name)}
          picture={picture}
          size="page"
          alt="Your picture"
          preview={previewed ? canvas : undefined}
        />
        <div className="picture-buttons">
          {unsaved ? (
            <>
              {/* Not "disabled": that would take the focus from the button. */}
              <button
                ref={saveButton}
                type="button"
                className="button-primary"
                aria-disabled={busy}
                aria-describedby="picture-sentence"
                onClick={() => {
                  if (!busy) save.mutate(chosen);
                }}
              >
                {save.isPending ? 'Saving…' : 'Save picture'}
              </button>
              <button type="button" disabled={save.isPending} onClick={cancel}>
                Cancel
              </button>
            </>
          ) : (
            <>
              {approved && (
                <button
                  ref={chooseButton}
                  type="button"
                  aria-disabled={busy}
                  onClick={() => {
                    if (!busy) input.current?.click();
                  }}
                >
                  {account.picture ? 'Change picture' : 'Choose a picture'}
                </button>
              )}
              {account.picture && (
                <button
                  type="button"
                  className="button-quiet"
                  aria-disabled={busy}
                  onClick={() => {
                    if (busy) return;
                    setFault(undefined);
                    setDone(undefined);
                    remove.mutate();
                  }}
                >
                  Remove picture
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={PICTURE_TYPES.join(',')}
        aria-label="Picture file"
        hidden
        onChange={(event) => void choose(event)}
      />
      <p id="picture-sentence" className="muted">
        {unsaved
          ? 'This is how it will look. Only a square from the middle of the picture is kept, and it is shown as a circle. If your face is cut off, crop the picture on your device and choose it again.'
          : approved
            ? 'JPEG, PNG, or WebP, up to 10 MB. Location details are removed.'
            : account.picture && 'You can add a picture when your account is approved.'}
      </p>
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">
        {preparing
          ? 'Preparing your picture…'
          : done === 'saved'
            ? 'Your picture is saved.'
            : done === 'removed'
              ? 'Your picture was removed.'
              : ''}
      </p>
      {problem && <p role="alert">{problem}</p>}
      {picture.failed && !previewed && <p role="alert">Your picture could not be loaded.</p>}
      <p>
        Your picture takes the place of your initials on this site. Today only you, administrators,
        and support staff see it.
      </p>
    </section>
  );
}
