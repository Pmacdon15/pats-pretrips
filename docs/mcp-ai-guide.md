# Using Pat's PreTrips from an AI assistant

PreTrips has an MCP server at **`https://patspretrips.ca/api/mcp`**. Connect it to Claude, Muse, Gemini or any other app that supports MCP connectors. Then send the assistant a photo of the odometer and the truck's licence plate, tell it the make and model, and it starts your pre-trip for you. It can also update a trip from the last 24 hours, like a new odometer reading or a defect you found on route.

The rules below are sent to every assistant automatically when it connects (the server's MCP `instructions`, in `src/mcp/instructions.ts`), so you don't need to paste anything.

## Connecting

1. In your AI app, add a custom connector with the URL `https://patspretrips.ca/api/mcp`.
2. When it asks, sign in with your PreTrips account (Clerk, the same sign-in as the website). The assistant only ever sees your own trips.
3. Send it your photos, e.g. *"Start my pre-trip"* with a picture of the dash and one of the plate.

The **Connect AI** page (`/connect`) is static: just the URL and these steps. OAuth sign-in is the only way in. Personal API keys (`Authorization: Bearer ppt_…`) are no longer accepted: such a token gets the normal `401 invalid_token`, counts as a failed sign-in for the rate limit, and logs `MCP: refused a personal API key: API keys are no longer accepted, only OAuth sign-in`. Reconnect that app with OAuth.

### Setting up sign-in (once, in Clerk)

PreTrips signs in with Clerk, like Budget and Clock Out. Clerk registers AI apps by itself, as long as it's switched on:

- **Claude, ChatGPT and other apps that register themselves**: in the Clerk dashboard for PreTrips, go to **Configure → OAuth applications** and turn on **Dynamic client registration**. That's all: the AI app finds Clerk through `/.well-known/oauth-protected-resource/api/mcp`, registers, and sends the driver to sign in.
- **Apps that ask for a Client ID (Muse, sometimes Gemini)**: in **OAuth applications**, add an application for that app, add its callback URL (Gemini's looks like `https://oauth-redirect.googleusercontent.com/r/...`), turn on PKCE (public client) or keep the secret for apps that ask for one, and give the app the Client ID with `https://patspretrips.ca/api/mcp` as the server URL.
- **Default scopes:** some clients (Clerk names Claude and ChatGPT) may leave out `scope` when they send the driver to sign in, and then Clerk gives the token the instance's default scopes. In **OAuth applications → Settings → Client onboarding**, set **Default scopes for dynamic clients** to `profile email offline_access`. The server refuses OAuth tokens without `email` (see below).
- **Token audience (recommended):** see [Binding tokens to PreTrips](#binding-tokens-to-pretrips).

The issuer AI apps are told about is the Clerk Frontend API from `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (e.g. `https://clerk.patspretrips.ca`); set `MCP_OAUTH_ISSUER` to override it. Access tokens are checked with Clerk's Backend API (`CLERK_SECRET_KEY`), and the driver's email is their Clerk primary email. Ask for the scopes `profile email offline_access` (not `openid`: Clerk rejects a dynamic client registration that asks for it, as Muse found); `offline_access` gets the refresh token that keeps the connector signed in (Gemini needs it).

**Scopes the server requires.** An OAuth access token must carry the `email` scope (`REQUIRED_OAUTH_SCOPES` in `src/mcp/auth.ts`), because tools act as the driver's email and the driver has to have agreed to share it with that app. A token without it gets the normal `401 invalid_token`, so the client signs in again asking for the advertised scopes; the log line `MCP: refused an access token for client … without the email scope (it has: …)` shows which app and what it was granted. `profile` isn't required.

### Binding tokens to PreTrips

Without an audience check, any OAuth access token Clerk issued for the driver is accepted, whichever app it was issued to, and with dynamic client registration on anyone can register an app. To bind tokens to this server:

1. In the Clerk dashboard (production instance), open **Agents → MCP servers**, select **Add MCP server** (or **Get started**), enter `https://patspretrips.ca/api/mcp` as the **MCP URL** exactly (no trailing slash) and save. Per Clerk's docs, adding the first MCP server turns on audience claims (`aud`) in access tokens, and Clerk's own MCP guide then checks that `aud` includes that URL. Fix anything the dashboard's connection test reports.
2. Reconnect one AI app (or wait for one to refresh its token), then look in the Vercel logs for the line `MCP: MCP_TOKEN_AUDIENCE is unset, … (this token's aud: …)`. It appears once per server instance in production. When it shows `["https://patspretrips.ca/api/mcp"]`, the value is confirmed. If it still says `none`, audience claims aren't on yet: don't set the variable.
3. In Vercel → Project → Settings → Environment Variables, set `MCP_TOKEN_AUDIENCE=https://patspretrips.ca/api/mcp` for Production and redeploy. From then on a token whose `aud` doesn't include that URL, or that has no `aud`, is refused with `401 invalid_token`, so apps holding tokens from before step 1 have to sign in again.

What isn't confirmed: whether Clerk takes `aud` from the `resource` parameter clients send (RFC 8707) or from the MCP servers list, and whether refresh tokens issued before step 1 come back with an `aud`. That's why the server doesn't enforce the audience until `MCP_TOKEN_AUDIENCE` is set, and why step 2 checks the real value first.

### Production instance

Clerk's production instance runs on `patspretrips.ca`. The DNS is on Vercel, which already has:

| Name | Type | Value |
| --- | --- | --- |
| `clerk` | CNAME | `frontend-api.clerk.services` |
| `accounts` | CNAME | `accounts.clerk.services` |

Clerk also lists three email records (`clkmail`, `clk._domainkey`, `clk2._domainkey`) whose values are specific to the instance. Add them in Vercel from the Clerk dashboard's **Domains** page, then deploy the certificates there. Use the production keys (`pk_live_…`, `sk_live_…`) in Vercel's Production environment; the Connect AI issuer is then `https://clerk.patspretrips.ca`.

### Database

Run `src/lib/sql/2026-11-12-ai-connector.sql` once against the database. It adds an index on trips (and the old `pt_api_keys` table); it's safe to run again. Then run `src/lib/sql/2026-11-18-revoke-api-keys.sql`, which marks every personal API key revoked now that keys are no longer accepted. For defect repairs, also run `src/lib/sql/2026-11-13-defect-repairs.sql` (the `pt_defect_repairs` table), then `src/lib/sql/2026-11-14-repair-shop-or-mechanic.sql`. For signed pre-trips, run `src/lib/sql/2026-11-15-pretrip-signatures.sql` (the `pt_driver_signatures` and `pt_trip_signatures` tables and `PTTrips.signed_at`). For rate limits, run `src/lib/sql/2026-11-16-rate-limits.sql` (the `pt_rate_limits` table; see [rate-limits.md](rate-limits.md)). For the "Allow AI apps to sign for me" setting, run `src/lib/sql/2026-11-17-ai-signing-setting.sql` (`pt_driver_signatures.allow_ai_signing`, off for everyone until they turn it on); until it's run, AI apps can't sign and the server logs once that the column is missing. For the audit trail of what AI apps (and the web app) change, run `src/lib/sql/2026-11-19-audit-events.sql` (the `pt_audit_events` table; see [audit-trail.md](audit-trail.md)); until it's run, changes are saved as usual and the server logs once that the table is missing. For saved vehicles (the **Vehicles** page and the vehicle tools), run `src/lib/sql/2026-11-20-vehicles.sql` (the `pt_vehicles` table); until it's run, no vehicles are listed and saving one fails with a message. For saved carriers (the **Carriers** page), run `src/lib/sql/2026-11-21-carriers.sql` (the `pt_carriers` table); until it's run, no carriers are listed and saving one fails with a message. (`makeDb.sql` creates the trips table on a new database; it's safe to run again, but does nothing to an existing one.)

## The rules

1. **Read the photos.** The assistant reads the odometer (whole kilometres, without the tenths digit), the truck plate and any trailer plates, and the make and model from a badge or from you. It never guesses a digit it can't read.
2. **Look up the defaults.** `get_trip_defaults` with the plate gives the carrier, carrier address and inspection address from your last trip and, if you've driven that truck before, its make, model, trailers and last odometer.
3. **Confirm the whole trip with you.** For example: *"Start a pre-trip: Freightliner Cascadia, plate ABC 1234, 482,317 km, carrier Acme Freight (12 Depot Rd), inspected at 455 Yard Ave, no defects. OK?"* It always asks where you're inspecting and whether you found defects. Nothing is saved until you say OK.
4. **`start_trip` saves it.** Defects use the app's names (`list_defect_categories`). Remarks are required: your words, or "No defects found".
5. **Signed only if you allow it.** An AI app can only sign a pre-trip for you if you saved a signature on the website's **Signature** page (`/signature`, or tick "Save my signature" the first time you sign a pre-trip there) **and** turned on **Allow AI apps to sign for me** on that page. It's off until you turn it on, including for signatures saved before the setting existed, and deleting your saved signature turns it off (a new signature starts with it off); replacing your signature keeps your choice. With it on, every trip the assistant starts is signed with your saved signature: saying OK to the trip is your sign-off. With it off (or without a saved signature), trips the assistant starts are saved unsigned, the assistant tells you so with a link to the trip, and you sign it on the trip's page; `update_trip` with `sign: true` is refused. `get_trip_defaults` tells the assistant whether you have a signature (`saved_signature`) and whether it may sign (`ai_signing_allowed`). Each trip keeps a copy, so changing your saved signature never changes a signed trip, and trips signed by an AI app record which app signed them.
6. **Saved vehicles.** Save the trucks you drive on the website's **Vehicles** page (`/vehicles`) or by asking the assistant (`add_vehicle`); edit or delete them there or with `update_vehicle` and `delete_vehicle`. `get_trip_defaults` lists them, and `start_trip` with `vehicle_id` fills in that vehicle's make, model and plates (anything passed as well wins). On the website, pick one under **Saved vehicle** on a new pre-trip. A trip copies the details when it's started, so changing or deleting a vehicle never changes a saved trip. Saved trailers work the same way (`list_trailers`, `add_trailer`, `update_trailer`, `delete_trailer`).
7. **Organizations.** If you belong to organizations, `list_organizations` lists them. Pass an `organization_id` to the vehicle and trailer tools to use that organization's shared fleet: any member can list it, and admins can add, edit and delete its vehicles and trailers, in every organization they're an admin of. Pass it to `get_trip_defaults` and `start_trip` when driving for the organization: its vehicles are suggested and it's the trip's carrier. See [organizations.md](organizations.md).
8. **Odometer going backwards?** If the reading is lower than the truck's last one, the assistant gets a warning and checks the photo with you.
9. **Updates for 24 hours.** `update_trip` changes only the fields you pass. Defects and remarks are only added to, never removed. Trips older than 24 hours can't be changed, same as on the website. **Once a trip is signed, its details are locked**: the carrier, carrier and inspection addresses, make, model, odometer and plates can't change, so the signature always matches what you signed. Only on-route defects and remarks can still be added (within the same 24 hours). A locked change answers `signed_locked` and saves nothing; if a signed trip has a wrong detail (say the odometer), start a new trip with the right one. The database enforces this too (`updateTripDb` in `src/lib/db/trips.ts`), so no app can get around it. Each trip the assistant sees says `can_edit_details` and lists `locked_fields`.
10. **Repairs, any time.** When a defect is fixed (say a mechanic replaced a tire), `mark_defect_repaired` records who fixed it, the invoice number and date, a compressed copy of the invoice and the mechanic's signature. The trip still shows the defect as found; the repair sits beside it, so `list_defects` (and the website's **Defects** page) shows a clear record of what's open and what was fixed. `undo_defect_repair` reopens one recorded by mistake.
11. **Defect photos.** Send the assistant a picture of a defect and it can add it to a trip from the last 24 hours with `add_defect_photos` (tagged with one of the trip's defects, or as a general photo; up to 8 a trip, compressed like the ones taken on the website). `get_trip` lists a trip's photos with links, `get_defect_photos` returns them as images the assistant can look at, and `delete_defect_photo` deletes one within the same 24 hours, only when you ask. See [defect-photos.md](defect-photos.md).

## Tools

| Tool | What it does | Changes data? |
| --- | --- | --- |
| `list_defect_categories` | The defect names PreTrips uses | No |
| `get_trip_defaults` | Suggestions for a new trip from your last trip and, with `truck_plate`, that truck's make, model, trailers and last odometer, whether you have a saved signature (`saved_signature`) and whether AI apps may sign with it (`ai_signing_allowed`) | No |
| `start_trip` | Saves a new pre-trip: `odometer`, `make` and `model` (or a saved vehicle's `vehicle_id`), `carrier` (or `organization_id`: the organization is then the carrier and `vehicle_id` one of its fleet's), `carrier_address`, `inspection_address`, `remarks`, optional `truck_plate`, `trailer_plate_a`, `trailer_plate_b`, `defects`, `sign` (default `true`: signs with your saved signature, only if you turned on "Allow AI apps to sign for me"; the answer's `signing` is `signed`, `ai_signing_off`, `no_saved_signature` or `not_requested`) | Yes |
| `update_trip` | Changes a trip from the last 24 hours: `trip_id` plus only what changes; `add_defects` and `add_remarks` add on-route defects (the only changes a signed trip takes); `sign: true` signs an unsigned trip with your saved signature, only if you turned on "Allow AI apps to sign for me" (otherwise refused with `ai_signing_off`, nothing changed) | Yes |
| `list_trips` | Your trips in one space, 10 per page: `when` is `current` (last 24 hours) or `past`; `organization_id` for an organization's trips. An empty list says which of your other spaces have trips | No |
| `get_trip` | One trip by `trip_id`, with each defect open or repaired and its defect photos (`photos`: id, defect, link) | No |
| `list_defects` | Your defect record: `status` is `open`, `repaired` or `all`; optional `truck_plate` | No |
| `mark_defect_repaired` | Marks a trip's defect fixed: `trip_id`, `defect`, `mechanic_name` and/or `shop_name` (at least one), optional `invoice_number`, `repaired_on`, `notes`, `invoice_base64` (PDF or photo, compressed before saving), `signature_base64` | Yes |
| `undo_defect_repair` | Removes a repair by `repair_id`, so the defect is open again | Yes |
| `add_defect_photos` | Adds photos to a trip from the last 24 hours: `trip_id`, `photos` (each `image_base64` and an optional `defect` from the trip); up to 8 a trip | Yes |
| `get_defect_photos` | A trip's defect photos as images (all, or one with `photo_id`), each with its defect and link | No |
| `delete_defect_photo` | Deletes a photo by `photo_id`, within 24 hours of the trip | Yes |
| `list_organizations` | The organizations you belong to, each with its `organization_id`, your role and `is_admin` | No |
| `list_vehicles` | Saved vehicles, each with a `vehicle_id`: yours, or an organization's with `organization_id` | No |
| `add_vehicle` | Saves a vehicle: `make`, `model`, optional `name`, `truck_plate`, `trailer_plate_a`, `trailer_plate_b` (up to 50 vehicles); `organization_id` adds it to that organization's fleet (admins only) | Yes |
| `update_vehicle` | Changes a saved vehicle: `vehicle_id` plus only what changes (`""` removes a name or plate); `organization_id` for an organization's (admins only) | Yes |
| `delete_vehicle` | Deletes a saved vehicle by `vehicle_id`; trips already saved are unchanged; `organization_id` for an organization's (admins only) | Yes |
| `list_trailers` | Saved trailers, each with a `trailer_id`: yours, or an organization's with `organization_id` | No |
| `add_trailer` | Saves a trailer: `plate`, optional `name` (up to 50 trailers); `organization_id` for an organization's (admins only) | Yes |
| `update_trailer` | Changes a saved trailer: `trailer_id` plus a new `name` (`""` removes it) and/or `plate`; `organization_id` for an organization's (admins only) | Yes |
| `delete_trailer` | Deletes a saved trailer by `trailer_id`; `organization_id` for an organization's (admins only) | Yes |

In AI apps that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps) (Claude, ChatGPT and others), `list_trips`, `get_trip`, `start_trip` and `update_trip` also show their result as a trips card in the chat: each trip's truck, plates, odometer, defects and remarks, with a link to open it in PreTrips (and, for `get_trip`, how many defect photos it has, linked to them on the trip page). `list_defects` shows defects and repairs in it, and the vehicle tools show the saved vehicles. The card is the `ui://pats-pretrips/trips-card.html` resource (`src/mcp/trips-card.ts`); apps without MCP Apps just read the text answer.

## How it's built

The same way as Budget and Clock Out: `src/app/api/mcp/route.ts` runs [`mcp-handler`](https://www.npmjs.com/package/mcp-handler) (Streamable HTTP, stateless) behind `src/mcp/http.ts`, which handles CORS, case-insensitive `Bearer` tokens, the `401` sign-in challenge pointing to `/.well-known/oauth-protected-resource/api/mcp`, and plain JSON answers for clients that don't take event streams. Tool schemas are advertised in the JSON Schema subset Gemini accepts (`src/mcp/portable-schema.ts`). `src/mcp/auth.ts` checks Clerk OAuth access tokens with Clerk's Backend API; nothing else is accepted. Tools take the driver only from the verified token, never from their arguments.

CORS on `/api/mcp` and the `/.well-known` documents allows any origin on purpose: browser-based MCP clients run on origins nobody can list in advance, and auth is a bearer token, never a cookie, so no response allows credentials. The request headers a browser may send are a fixed list, `ALLOWED_REQUEST_HEADERS` in `src/mcp/http.ts` (the MCP headers plus harmless ones such as tracing and cache headers), not an echo of whatever is asked for. If a client's preflight asks for a header that isn't on the list, the browser blocks that client and the server logs `CORS: a preflight to … asked for the "…" header, which isn't allowed` once per header name; add the header to the list if the client is legitimate.
