// The button by a message that loading the page again can help with. An installed app has no
// button of the browser's for that (docs/specs/021-installable-app, FR-007). It stands
// outside the message's alert, so the spoken words are the message's alone.
import { pageLoad } from './page-load.ts';

export function LoadAgain() {
  return (
    <button type="button" onClick={() => pageLoad.again()}>
      Load again
    </button>
  );
}
