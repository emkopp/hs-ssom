# ADR 0032: A bucket for shared content, with people's pictures first

- **Status**: Proposed. Only the owner approves it, before part 2 of spec 023 is merged
- **Date**: 2026-12-30
- **Detail**: [spec 023](../specs/023-account-and-navigation/spec.md), part 2;
  [contract](../specs/023-account-and-navigation/contracts/pictures.md)

## Context

People may add one small picture of themselves. At first only they, administrators, and support staff see it. Later, teachers
and administrators may see the faces of a whole class, and members may see each other's comments. The owner asked for these
pictures to be kept in S3, in a place dedicated to shared content (2026-12-30).

A picture must go when its person is deleted, come back rightly in a restore, and leave no copy after 35 days. Course files
have a private bucket and five-minute links ([ADR 0020](0020-course-content-editor-pdf-and-files.md)), and a restore already
brings back old versions of them ([ADR 0028](0028-recovery-by-export-and-file-versions.md)).

## Decision

1. **Each environment gets one private bucket for shared content**, set up like the course files bucket and apart from it. Each
   kind of content has its own folder and its own rights. The first folder is `people/`.
2. **One picture for each person, always under the same name**, which is a one-way code of the person's ID. A new picture
   replaces the old one, so none can be left over. The person's record says only that there is one, and since when.
3. **One small size**: 256 pixels a side and at most 40 KB, made in the browser. It is sharp at the largest place on the
   screens, and 30 faces are about 1 MB.
4. **The picture is sent through the API**, which checks the person and the picture before anything is stored. It must hold no
   hidden details ([ADR 0025](0025-pictures-and-youtube-in-course-text.md)). ADR 0020 keeps files out of the API because of
   their size, which does not apply here. The browser gets no way to write to the bucket.
5. **Pictures are shown by signed links that work for five minutes**, straight from S3. They come inside the answer that lists
   the people, so a page with many faces needs no request to the API for each. The browser may keep a picture for one hour.
6. **Who may see a picture is decided when that answer is made.** To let teachers see their class later, the answer for that
   page gains the links. No file moves. A wider audience also needs new words on the privacy page.
7. **Production keeps old versions for 31 days**, as for course files. Dev keeps none.

## Consequences

- **The owner has steps on their computer, before part 2 is merged**: apply the bootstrap change for dev and for production,
  then both parts of the separation check. The release role and the limit on functions name each bucket and do not know this
  one.
- The page's security policy gains the bucket as a source of pictures, and nothing else.
- Anyone who is given a link can open it for five minutes, as with course files. If access is taken away, a link already
  given works until then, and a browser may show its own copy for up to an hour.
- **Deletion** removes the picture by the person's ID. **A restore** gives a picture back only to a person who gets a record
  that says there is one, and corrects a record whose picture is gone. Both commands must be extended.
- On production, a replaced or removed picture is gone 31 to 32 days later. AWS says that this can be delayed but gives no
  limit; 3 days are left before the 35.
- Production's bucket cannot be deleted while it holds anything. Dev's can, so that teardown works.
- **Cost**: about USD 0.01 a month for each environment with 50 active people, and almost nothing when idle.

## Alternatives

- **The people table**, proposed first. No new resource and no owner's step, but each face would pass through a function that
  serves few requests at once. Too slow for a class. The owner chose S3.
- **The course files bucket.** The function for courses could then read and delete people's pictures.
- **A name that the present limits already allow**, such as `...-files-shared-...`. It saves the owner's steps, but a rule
  made for course files would then silently cover people's faces, and three scripts expect only one such bucket.
- **CloudFront with signed cookies or links.** Quicker for far-away readers, but adds a signing key to keep and renew. It can
  be put in front of this bucket later.
