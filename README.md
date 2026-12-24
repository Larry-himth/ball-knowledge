# 0% Ball Knowledge, 100% Rant Awards

A private, mobile-first awards ballot for a friends' group chat. Voters register with a display name, four-digit PIN, and group access code. Votes are private, changes can be controlled by the admin, and totals stay hidden until the scheduled ceremony.

## Stack and security notes

- Next.js App Router, TypeScript, Tailwind CSS, Supabase Postgres.
- Supabase is accessed only from server code with the service-role key. Do not add a `NEXT_PUBLIC_` prefix to that key.
- Signed, seven-day, `httpOnly`, `SameSite=Strict` session cookies are used for voters and the single admin. `SESSION_SECRET` signs sessions and hashes IPs before storing rate-limit buckets.
- PINs and group access codes are bcrypt-hashed. Display names have a database-enforced case-insensitive unique key.
- Database constraints enforce one vote per voter/category and that each nominee belongs to the selected category. A database trigger enforces voting deadlines and the vote-change setting. Voted categories and people cannot be deleted.
- The results handler is dynamic, disables caching, and refuses to query or return results until the reveal time or the explicit admin reveal override. The admin turnout API returns only category turnout counts and names of voters who are not finished; it never returns nominee selections.
- Mutations require a same-origin request and use a database-backed per-IP rate limiter.

## Local setup

1. Install Node.js 20.9 or later and npm.
2. Clone/download this project and install dependencies:

   ```sh
   npm install
   ```

3. Create a Supabase project. In **Project Settings → API**, copy the project URL and the `service_role` key. Keep the key private.
4. In the Supabase SQL Editor, run the migrations in order: `202612160001_initial_schema.sql`, `202612160002_nominee_photo_storage.sql`, `202612160003_ceremony_audio_settings.sql`, `202612160004_ceremony_audio_playlist.sql`, `202612160005_category_audio.sql`, `202612240001_shared_people.sql`, `202612240002_multi_nominee_voting.sql`, then `202612240003_single_nominee_voting.sql`. Optionally run `supabase/seed.sql` for example categories and nominees.
5. Copy `.env.example` to `.env.local` and set:
   - `SUPABASE_URL`: your Supabase project URL.
   - `SUPABASE_SERVER_KEY`: the server-only service-role key or a Supabase secret key. Do not use a publishable key.
   - `SESSION_SECRET`: a random secret of at least 32 characters (for example, generate one with `openssl rand -base64 48`).
   - `ADMIN_PASSWORD`: a long, unique admin password.
   - `NEXT_PUBLIC_SITE_URL`: `http://localhost:3000` for local development.
6. Start the app:

   ```sh
   npm run dev
   ```

   Visit `http://localhost:3000/control-room`, sign in with `ADMIN_PASSWORD`, set a group access code, create categories and add people, and set the deadline and reveal time. Each person is available as a nominee in every category. Share the group code with voters. Voters register at `/login`.

The Supabase free tier may pause an inactive project; the first request after inactivity can take longer. Admin can drag an image into the nominee photo box or choose a local image file. JPEG, PNG, and WebP files up to 15 MB are resized to at most 1200 pixels and converted to WebP in the browser before upload (4 MB upload limit). Admins can also drag-and-drop or select audio files in Event Settings or attach a song to each category: MP3, M4A, AAC, WAV, OGG, OPUS, or WebM, up to 4 MB per file. Audio files are uploaded by authenticated server routes into a private playback bucket; only signed-in voters receive temporary playback URLs, and the service-role key remains server-only. Direct HTTPS audio-file links are supported too.

### Local troubleshooting

- If the homepage says server credentials are missing, check that `.env.local` contains `SUPABASE_URL` and `SUPABASE_SERVER_KEY`. The key must be a server-side service-role or secret key; publishable keys cannot perform the server-only database operations this app requires.
- Stop and restart `npm run dev` after changing `.env.local`.
- `/control-room` is the separate admin URL; `/admin` redirects there. The dashboard is shown only when the signed admin session is valid. Without a session, use the admin password form. Sign out clears the admin cookie even if Supabase is temporarily unavailable.
- Voter registration and sign-in both establish the voter session immediately. Admin and voter sessions use separate cookies and can remain signed in independently in the same browser.
- If an API request fails, the dashboard displays a readable error instead of trying to parse an HTML server error as JSON. Check the terminal and confirm the SQL migration has been run in the configured Supabase project.
- For a hosted admin login, `ADMIN_PASSWORD` must be set in the hosting provider's environment variables for the deployed environment. It is separate from the local `.env.local`; after changing it, redeploy the app. Also configure `SESSION_SECRET` (at least 32 characters), `SUPABASE_URL`, and `SUPABASE_SERVER_KEY`. The login form now reports missing admin/session configuration directly.

## Supabase setup details

The migration enables row-level security and revokes direct table/function access from `anon` and `authenticated`. This application does not use Supabase from the browser; requests go to Next.js route handlers, which authenticate the signed cookie and use the service-role key on the server.

If you change the schema, create a new migration rather than editing a migration already applied to a deployed database. Never commit `.env.local`, service keys, or the real admin password.

The timed results ceremony starts automatically: nominee cards stay on screen for about eight seconds, the final nominee gets a longer suspense beat, and each winner remains on screen for about twelve seconds. Admins can maintain an ordered playlist of background tracks, attach a song to each category, and add separate drum-roll and winner-reveal cues. The voter-side player fades between the ambient playlist and the selected category's song, advances ambient tracks automatically, and stops on admin pages or when the voter signs out or their session expires. Voters can mute or unmute playback using the control at the bottom of the page. Use uploaded files or direct HTTPS links to audio files; Spotify, SoundCloud, and YouTube page links are not direct audio and cannot play invisibly in the background. Browsers and mobile operating systems can block autoplay until the visitor has interacted with the site; the player retries after interaction, but no website can override that browser policy. The ceremony timing never waits for audio.

## Deploy to Vercel

1. Push the project to a private GitHub repository and import it in Vercel.
2. In Vercel **Project → Settings → Environment Variables**, set `ADMIN_PASSWORD`, `SESSION_SECRET` (at least 32 random characters), `SUPABASE_URL`, and `SUPABASE_SERVER_KEY` for Production (and Preview if needed). Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS deployment URL. Local `.env.local` values are not automatically used by Vercel.
3. Ensure `SESSION_SECRET` is a fresh, random value and `ADMIN_PASSWORD` is unique. Keep `SUPABASE_SERVER_KEY` server-only; do not prefix it with `NEXT_PUBLIC_`.
4. Deploy. Vercel detects the Next.js app and runs its production build.
5. Open `/control-room`, set the access code and event schedule, then add categories and people. Each person becomes a nominee choice in all categories. Share the registration URL and access code in the group chat.

Vercel free tier and Supabase free tier are suitable for a small private event. Supabase service-role access bypasses RLS, so protect the Vercel environment variables and only grant admin access to trusted operators.

## Running an event

1. Sign in at `/control-room` using the configured admin password.
2. Set the group access code, voting deadline, and results reveal time. Both datetime inputs are interpreted and labeled as **Africa/Kampala (EAT, UTC+3)**. The reveal can be scheduled after the deadline.
3. Add and order categories, then add the people voters can choose from. Each person is automatically made available in every category; add people before inviting voters.
4. Leave voting on **Follow deadline** to use the scheduled close, or manually open/close it with the voting override. The database enforces the final open/closed state.
5. Choose whether voters can change a saved vote. Voters choose one person per category. Results show every nominee ranked by total votes, with the highest tally winning (ties share the award).
6. Use **Turnout** to see registered count, category completion counts, and names of voters who have not finished. Selection privacy is maintained for admins.
7. At the scheduled reveal, `/results` unlocks automatically. To start early, set **Reveal results now**. The ceremony reveals a category's nominees first, then its winner; the recap includes winners, turnout, the most dominant winner, and the closest race. Winner cards can be shared or downloaded from the recap.

## Test checklist

- **Double-vote attempt:** Submit one vote, then attempt a second direct `POST /api/votes` for the same category. Confirm there is one row for that `(user_id, category_id)` and the selected vote updates only when changes are allowed.
- **Reveal-before-time attempt:** Before `reveal_at`, request `GET /api/results` directly (including after a client-side override attempt). Confirm it returns HTTP 403 and no totals. Then use the admin reveal override and confirm results unlock.
- **Duplicate name attempt:** Register `RAY` and then ` ray `. Confirm the second registration is rejected with a clear duplicate-name message.
- **Vote after deadline:** Set a past deadline with no open override and submit a vote directly to `POST /api/votes`. Confirm HTTP 403 and that the database trigger prevents insertion. Repeat with the admin close override.

For manual API testing, sign in through the browser first so requests carry the session cookie and same-origin headers. Do not copy votes, PIN hashes, access-code hashes, or service credentials into logs or issue reports.
