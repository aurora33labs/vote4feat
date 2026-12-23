# Installing VOTE4FEATURES: a guide for AI agents

Written for an AI agent that can run shell commands (Claude Code, Codex, Gemini CLI…). People can follow it too.

**Goal:** VOTE4FEATURES running at `http://localhost:4321`, with its PostgreSQL database in Docker and the administrator account created by the user.

## Rules for the agent

1. Talk to the user in their language. Before each command, say in one sentence what it does and ask for confirmation.
2. Never ask for passwords in the chat: the user types them in the browser. Don't print the contents of `.env`.
3. Never delete the `vote-features-data` volume: it holds every vote and account.
4. If the container `vote-features-db` or the file `.env` already exists, it is an earlier install: go to [Update](#update).
5. Check every step before going on. Some server messages are in Spanish.

## 1. Check the requirements

```bash
node --version
docker info --format '{{.ServerVersion}}'
git --version
docker ps -a --filter name=^vote-features-db$
```

Node.js must be 22.12 or later: <https://nodejs.org/en/download>. If Docker is missing or stopped, ask the user to install or open it: <https://docs.docker.com/get-docker/>.

## 2. Download it from GitHub

```bash
git clone https://github.com/aurora33labs/vote4feat
cd vote4feat
npm ci
```

## 3. Start the database

```bash
docker run -d --name vote-features-db --restart unless-stopped -e POSTGRES_USER=voteapp -e POSTGRES_PASSWORD=voteapp -e POSTGRES_DB=vote_features -p 127.0.0.1:5544:5432 -v vote-features-data:/var/lib/postgresql/data postgres:16-alpine
```

It is reachable only from this computer.

**Check:** `docker exec vote-features-db pg_isready -U voteapp -h 127.0.0.1` says `accepting connections`. It may take a few seconds.

## 4. Create the settings

This copies the example file and writes a random secret in it, without showing it:

```bash
cp .env.example .env
node -e "const fs=require('fs'),s=require('crypto').randomBytes(32).toString('hex');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace(/^BETTER_AUTH_SECRET=.*$/m,'BETTER_AUTH_SECRET='+s))"
```

Ask the user for their email and write it in `SUPER_ADMIN_EMAIL`, in `.env`. Whoever registers with that email becomes an administrator, so don't leave the example value.

If port 4321 is busy, choose another one: change it in `BETTER_AUTH_URL` and `PUBLIC_APP_URL`, and add a line such as `PORT=4400`.

## 5. Prepare and start it

```bash
npx tsx --env-file=.env src/db/migrate.ts
npm run build
```

Ask the user if they want sample tools and features. If so, run `npx tsx --env-file=.env src/db/seed.ts`.

Start the server. It keeps running, so use a background process or a separate terminal:

```bash
node --env-file=.env dist/server/entry.mjs
```

**Check:** `curl -fsS -o /dev/null -w '%{http_code}' http://localhost:4321/` returns `200`.

## 6. Create the administrator account

Open <http://localhost:4321/register> and ask the user to create their account now. The first person to register becomes the administrator.

## 7. Tell the user

- The app is at <http://localhost:4321>. Access rules, tools and vote budgets are in `/admin`.
- The database starts again with Docker; the app doesn't. To start it, run `node --env-file=.env dist/server/entry.mjs` in the `vote4feat` folder.
- Only this computer can open it. For the whole team, follow [Put it on the internet](README.md#put-it-on-the-internet).

## Update

Stop the app. In the `vote4feat` folder, back up the database first:

```bash
docker start vote-features-db
docker exec vote-features-db pg_dump -U voteapp -d vote_features -Fc -f /tmp/backup.dump
docker cp vote-features-db:/tmp/backup.dump ../vote4feat-backup.dump
```

Then update and start it again:

```bash
git pull
npm ci
npx tsx --env-file=.env src/db/migrate.ts
npm run build
node --env-file=.env dist/server/entry.mjs
```

## Troubleshooting

| Problem | What to do |
|---|---|
| `DATABASE_URL no está configurada` | The command didn't load `.env`. Use the commands above, with `--env-file=.env`. |
| `ECONNREFUSED` on port 5544 | Start the database: `docker start vote-features-db`. |
| Port 5544 is busy | Use another port in the `docker run` command and in `DATABASE_URL`. |
| `Invalid origin` when signing in | The address in the browser must match `BETTER_AUTH_URL`. |
| Uninstall, keeping the data | Stop the app, then `docker stop vote-features-db` and `docker rm vote-features-db`. |
