# Future Ideas

Ideas to consider later. **Nothing here is approved, planned, or promised.** An idea leaves this list when the owner
asks for a spec, or drops it. The spec then holds the details.

To add one, write a row: the idea in a few words, why it would help, what has to come first, and the date.

## Fast tracks

| Idea | Why | What comes first | Added |
|------|-----|------------------|-------|
| **A Fast Track Foundations certificate**, sent to a person who finishes | Marks the achievement | Saved progress (below). Progress kept only in a browser cannot show that someone finished | 2026-12-28 |
| **Save reading progress to the site**, not only in the browser | Progress follows the person to any device, and the school can see completion | Reading progress in the browser. New wording on the privacy page | 2026-12-28 |
| **Give each Didache chapter its own address** | A reload or a shared link opens the same chapter | The same change for Irenaeus | 2026-12-28 |
| **Return to the same chapter after signing in** | A shared link to a chapter works for someone who is signed out | An address for each chapter | 2026-12-28 |

## People and access

| Idea | Why | What comes first | Added |
|------|-----|------------------|-------|
| **Polish the administration pages** | Approving and looking after people gets easier as more join | Seeing how the pages do with real people, after [spec 015](specs/015-open-sign-up/spec.md) | 2026-12-28 |
| **A real email sender**, in place of AWS's built-in one | More than 50 emails a day, for dev and production together. A stranger could no longer use them all up so easily | A decision record, because it is a new service. A sending address of the school's, and records for the domain, which today says that it sends no mail | 2026-12-28 |
| **Let people delete their own account** | They need not ask the school | Deletion by the owner ([spec 015](specs/015-open-sign-up/spec.md)). A decision on what a teacher's course material becomes | 2026-12-28 |
| **A message center on the page after signing in**, where the school can show messages | People see news from the school each time they sign in | The page after signing in, which asks about staying signed in ([spec 021](specs/021-installable-app/spec.md)). A decision on who writes messages, who sees them, and how long they stay. A place to keep them | 2026-12-28 |

## Mobile app

| Idea | Why | What comes first | Added |
|------|-----|------------------|-------|
| **Read the fast tracks offline** in the installed app, with a word when a new version is ready | Reading goes on without a connection | The installable app ([spec 021](specs/021-installable-app/spec.md)) | 2026-12-28 |
| **Send notifications** from the installed app, to people who ask for them | People hear about news from the school without opening the app. It does not need the app stores | Offline reading (above), which adds the background part of the app that notifications also need. On an iPhone, iOS 16.4 or later and the app on the home screen. A decision on what is worth a notification, a way to send them, and new wording on the privacy page | 2026-12-28 |
| **Put the app in the Apple and Google stores**, by wrapping the same code with Capacitor | People can find it in the stores, and it can send notifications | The installable app ([spec 021](specs/021-installable-app/spec.md)) and open sign-up on production ([spec 015](specs/015-open-sign-up/spec.md)), with people deleting their own account (above). A design for sign-in, API, and file access from inside an app. A check of the store rules and fees, such as whether Apple requires another sign-in choice beside Amazon | 2026-12-28 |
