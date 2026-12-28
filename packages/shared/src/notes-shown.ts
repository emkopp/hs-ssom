// Whether the site has notes (docs/specs/011-hide-notes). While this is false no one, in any role,
// may use them: the links are gone and the API refuses. The notes code and every saved note
// are kept.
//
// To show notes again, make this true and release it: docs/operations.md "Showing notes
// again". It has a file of its own so that tests can replace it and check both states.
export const NOTES_SHOWN: boolean = false;
