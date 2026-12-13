# Nexa Mini — Persistent Multi-Session WhatsApp Bot

Node.js 22+ / Baileys 6.7.18 / Supabase Postgres. Every WhatsApp number is stored as an independent `bot_sessions` row. The row contains that session's complete Baileys multi-file auth snapshot in `data` (JSONB), plus status and timestamps.

## 1. Supabase database setup

1. Create/open your Supabase project.
2. Open **SQL Editor** and run the complete `supabase.sql` file from this ZIP.
3. In Project Settings → API, copy the Project URL, server-side `service_role` secret, and publishable/anon key.
4. Add these as server environment variables in Railway/Vercel (never put the service-role key in frontend HTML or GitHub):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_ANON_KEY`
   - `PORT` (Railway normally supplies this automatically)
5. Deploy with Node.js 22+ and `npm start`.

**Important:** The ZIP intentionally contains no live `.env`. A Supabase service-role secret was embedded in the uploaded project; revoke/rotate that old key in Supabase before deploying. Use only the new key in your hosting environment.

## 2. Session persistence / recovery

- Each phone gets a separate ID, for example `dina_947XXXXXXXX`, and a separate row in `public.bot_sessions`.
- Credentials and Signal keys are snapshotted after credential/key updates, immediately after connection, and before disconnect cleanup.
- Writes are serialized per session to prevent overlapping database snapshots from racing each other.
- On process restart/redeploy, the bot restores each session's files from Supabase before reconnecting.
- Temporary network disconnects are marked `disconnected`; the saved credentials are retained and the bot retries with a delay. A temporary disconnect does **not** delete a valid session.
- A real WhatsApp `loggedOut` response removes that number's session because WhatsApp has invalidated its credentials. Pair it again to create a fresh session.
- Terminal `logged_out` / `error` database records older than 30 days are eligible for automatic cleanup. Valid disconnected sessions are deliberately not expired just because they are old; doing so would unexpectedly log out users.

No code can guarantee WhatsApp will never disconnect or log out a linked device. WhatsApp can revoke linked devices, change protocol behavior, or restrict unofficial clients. This setup protects saved auth data and recovers from ordinary restarts/network drops; it cannot override WhatsApp's own logout decisions.

## 3. Railway deployment notes

Supabase is the durable session store, so a Railway redeploy/restart does not depend on the container filesystem. Do not run two active Railway replicas with the same session IDs: both would try to control the same WhatsApp account. Use one bot process/replica unless you add a distributed session lock.

## 4. Local development

```bash
cp .env.example .env
# Fill in Supabase variables
npm install
npm start
```

If Supabase variables are absent, local development fallback writes to `data/sessions.json` and `sessions/`. That fallback is **not durable on ephemeral hosting**.

Pair using:

`GET /pair?number=947XXXXXXXX`

Admin dashboard: `/admin.html` (requires Supabase Auth and an admin/owner profile).

## 5. Plugins

All trusted `.js` files under `plugins/` and nested folders (including `plugins/nexa/`) are loaded recursively. Existing plugin files were retained. Plugins run with the WhatsApp account's permissions; only install code you trust. External media/AI plugins depend on third-party APIs and may stop working independently of the database.

## 6. Security

- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it through `/admin-config.js`, browser JavaScript, public repositories, or screenshots.
- The browser receives only the Supabase anon/publishable key and must authenticate through Supabase Auth.
- WhatsApp auth snapshots are credentials. Keep `bot_sessions` private with RLS enabled; do not create public read policies for it.
- Never share pairing codes, session JSON, or database exports.


## Railway performance and secrets

- Set `NODE_ENV=production` and `BAILEYS_LOG_LEVEL=silent`.
- Start with one Railway replica. This app keeps active WhatsApp sockets in process memory; multiple replicas can restore the same session more than once.
- Keep `AUTO_TYPING=false` unless needed. Auto-presence updates add network traffic.
- Monitor CPU, memory, and restart counts in Railway Metrics before increasing resources.
- Configure `SUPABASE_SERVICE_ROLE_KEY` and any provider API keys as Railway Variables. Never commit `.env`.
- Copy `.env.example` only for local development. The example contains placeholders, not working credentials.
- Group metadata and custom auto-reply files use short-lived caches to reduce repeated I/O/network calls.
- Message handling is serialized per chat to preserve order while different chats can progress independently.

### Important credential rotation

If a real `.env` file or service-role/API key has ever been uploaded to a chat, committed, or shared, rotate that credential in its provider dashboard and update Railway Variables. Removing a key from this ZIP does not invalidate the old key.
