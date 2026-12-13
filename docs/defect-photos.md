# Defect photos

Drivers can take pictures of the defects they find, on the pre-trip form or
later from the trip's page, and choose whether those pictures go in the
emailed PDF, in the email itself, both, or neither.

## Where the photos live

Photos are stored in a **private** [Vercel Blob](https://vercel.com/docs/vercel-blob)
store. A private blob has no public URL: reading it needs the store's token,
which only the server has. The browser only ever sees
`/api/photos/{id}`, which:

1. needs a signed-in driver,
2. looks the photo up by id **and** the driver's email (`pt_defect_photos`),
3. reads the image from Blob with the server's token,
4. serves it like the other stored files: `Cache-Control: private`, `nosniff`
   and the sandboxing `FILE_CSP` (see `src/lib/file-response.ts`).

Blob pathnames are `defect-photos/{tripId}/photo-<random>.jpg`. No email or
name goes in them, and the random suffix means they can't be guessed (they
can't be read without the token anyway).

## Setup

1. In the Vercel dashboard: **Storage → Create → Blob**, and choose
   **Private** access. Connect the store to the project. Vercel then sets
   `BLOB_READ_WRITE_TOKEN` for each environment.
2. For local development, pull it with `vercel env pull`, or copy it into
   `.env.local`.
3. Run `src/lib/sql/2026-12-13-defect-photos.sql` against the database. It
   creates `pt_defect_photos` and adds the `defect_photos` setting to
   `pt_email_settings` and `pt_org_email_settings`. It's safe to run again.

Until both are done the app still works: without the token, saving photos
says "Photo storage isn't set up on the server yet" (the pre-trip itself is
still saved) and emails have no photos; before the migration, trips show no
photos and the email setting reads as "In the PDF and the email".

## What is stored

Each photo is re-encoded on the server with sharp, whatever the browser sent:
a JPEG no larger than 1600 px, turned the right way up, with its metadata
(including any GPS position the camera wrote) dropped. The browser shrinks
photos to 2000 px first so several fit in one upload (server actions take at
most 5 MB).

- At most **8 photos per pre-trip** (`MAX_PHOTOS_PER_TRIP`).
- Photos can be added or deleted for **24 hours** after the pre-trip, like
  on-route defects. After that they're kept as part of the record.
- Each photo can be tagged with one of the trip's defects, or left as a
  general photo. A tag that isn't one of the trip's defects is dropped.
- Adding or deleting photos counts toward `PHOTO_WRITES` (60 an hour per
  driver, see docs/rate-limits.md) and is recorded in the audit trail as
  `photo.added` / `photo.deleted` (ids and defect names, never the images).
- Deleting a photo deletes its row and its blob. Deleting a trip deletes its
  rows (`ON DELETE CASCADE`); the app has no trip deletion today.

## AI apps (MCP)

The MCP server has the same photos (`src/mcp/photo-tools.ts`):

- `get_trip` lists a trip's photos (`photos`: id, defect, size, the
  `/api/photos/{id}` link and who added them). The trips card shows how many
  there are, linked to the trip page's photos; the card itself can't load
  them, since it has no network.
- `get_defect_photos` returns the images themselves as MCP image content, so
  the assistant can look at them (all of a trip's, or one with `photo_id`).
- `add_defect_photos` takes base64 images (each with an optional defect) and
  `delete_defect_photo` deletes one: the same rules, limits, rate limit and
  audit events as the website, with the AI app as the source.

## Photos in emails

The email settings page has a **Defect photos in emails** choice for the
space (the driver's own, or the organization's, set by its admins):

| Choice | PDF | Email body |
| --- | --- | --- |
| In the PDF and the email (default) | yes | yes, as inline images |
| In the PDF only | yes | a line saying how many are in the PDF |
| In the email only | no | yes |
| Leave them out | no | no |

Automatic emails use the space's choice. "Email this pre-trip" on a trip's
page shows the same choice when the trip has photos, starting from the
space's setting, and applies it to that one email.

Photos taken on the pre-trip form are saved before the automatic email is
prepared, so it includes them.

## Code

- `src/lib/photos/blob.ts`: the private Blob store (put, get, delete).
- `src/lib/photos/compress.ts`: re-encoding.
- `src/lib/photos/photos.ts`: the rules (owner, 24 hours, limit, tags).
- `src/lib/db/photos.ts`: `pt_defect_photos` queries, all scoped to the driver.
- `src/app/api/photos/[photoId]/route.ts`: serving a photo.
- `src/lib/actions/photos.ts`, `src/lib/actions/actions.ts` (`addTrip`): uploads.
- `src/components/photos/`: the picker and the trip page's photos card.
- `src/lib/email/pdf.ts`, `src/lib/email/trip-email.ts`: photos in the PDF and email.
