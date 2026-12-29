# Metrodoom

Run with Node.js 22.13 or newer.

    npm start

Open http://localhost:3000 and create an account. Returning users can sign in from another browser connected to the same server.

## Database

The Node server creates a SQLite database at `data/metrodoom.sqlite` on first startup. The `users` table contains account identities and salted password hashes. The `sessions` table stores expiring session-token hashes. The `user_data` table contains revisioned, account-owned records for instrument settings, the current drum pattern, drum arrangements, and metronome routines. The two preset libraries use distinct records. Tuner microphone input stays in the browser. In the sampler, imported audio and microphone takes are uploaded when you save a kit. SQLite stores these files in the account-owned sampler_audio table, separately from kit settings.

Set `METRODOOM_DATA_DIR` to a persistent directory to change the database location. Set `PORT` to change the listening port. For an HTTPS deployment behind a reverse proxy, set `METRODOOM_SECURE_COOKIE=1`. To take a filesystem backup, stop the server and copy the whole data directory, including any SQLite journal files.

## Existing browser saves

Sign in from the same site address and browser profile used for the previous version. Import runs before the instruments load. Imported keys are removed from browser storage after the server acknowledges the write. Named presets with conflicting content are imported under a distinct name. When existing account settings or a working pattern conflict with legacy values, the account version takes precedence and the original values remain in browser storage.

If another tab edits the same data record, stale saves are rejected and the app shows an unsaved-changes notice. Reload to retrieve the current account version.
