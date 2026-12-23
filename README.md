![VOTE4FEATURES: your team picks what’s next](docs/img/cover.png)

<p align="center"><b>English</b> · <a href="README.es.md">Español</a></p>

<p align="center"><a href="https://ko-fi.com/aurora33"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support us on Ko-fi" height="36"></a></p>

# VOTE4FEATURES

A voting board for your team. People propose features for the tools you already use, or new tools to adopt, and vote with a limited number of votes. That shows what really matters.

![How it works: propose an idea, vote with a limited budget and follow the roadmap](docs/img/how-it-works.png)

## Install it with a prompt

Paste this into an AI agent that can run commands on your computer (Claude Code, Codex, Gemini CLI…):

```text
Install VOTE4FEATURES on my computer from GitHub by following https://github.com/aurora33labs/vote4feat/blob/main/INSTALL.md step by step. Before you run each command, tell me what it does and ask me to confirm. When you finish, open the app so I can create the administrator account.
```

## Install it by hand

You need [Node.js 22.12 or later](https://nodejs.org/en/download), [Docker](https://docs.docker.com/get-docker/) (for the database) and Git.

```bash
git clone https://github.com/aurora33labs/vote4feat && cd vote4feat
docker run -d --name vote-features-db --restart unless-stopped -e POSTGRES_USER=voteapp -e POSTGRES_PASSWORD=voteapp -e POSTGRES_DB=vote_features -p 127.0.0.1:5544:5432 -v vote-features-data:/var/lib/postgresql/data postgres:16-alpine
cp .env.example .env
```

Open `.env` and change two values: a long random text in `BETTER_AUTH_SECRET` and your email in `SUPER_ADMIN_EMAIL`. Then:

```bash
npm ci
npx tsx --env-file=.env src/db/migrate.ts
npm run build
node --env-file=.env dist/server/entry.mjs
```

Open <http://localhost:4321/register> and create your account right away: the first person to register becomes the administrator.

## What it includes

![Features: vote budgets, public roadmap, comments, similar ideas, access rules and admin panel](docs/img/features.png)

The app is in English and Spanish.

## Settings

Everything here is changed in **/admin**, without restarting:

- Sign-in with a password, with an email link, or voting as a guest with only a name.
- Registration limited to your company's email domains.
- Votes per tool (10 by default) and for new tools (5 by default).

Email links need a [Resend](https://resend.com) key in `RESEND_API_KEY`. Without it, the link only appears in the server log.

## Put it on the internet

In [Railway](https://railway.com), create a project from this repository and add a PostgreSQL database. Set the start command to `npm start`, which also updates the database, and these variables:

| Variable | Value |
|---|---|
| `DATABASE_URL` | The one from your PostgreSQL service |
| `BETTER_AUTH_SECRET` | A long random text |
| `BETTER_AUTH_URL`, `PUBLIC_APP_URL` | The public address of the app |
| `SUPER_ADMIN_EMAIL` | Your email |
| `HOST` | `0.0.0.0` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional, to send emails |

Create your account as soon as it is online: the first person to register becomes the administrator.

## Development

```bash
npx tsx --env-file=.env src/db/seed.ts                               # sample tools and features
node --env-file=.env node_modules/astro/bin/astro.mjs dev --port 4321   # development server
```

Built with Astro, React, Tailwind CSS, Drizzle ORM, PostgreSQL and Better Auth. After changing `src/db/schema.ts`, `npm run db:generate` creates the migration; it needs `DATABASE_URL` in the environment.

## Support the project

VOTE4FEATURES is free for your team. If it is useful to you, [buy us a coffee on Ko-fi](https://ko-fi.com/aurora33).

## License

[Business Source License 1.1](LICENSE). You can use, modify and host it for free, for yourself or inside your organization. You can't sell it or offer it to third parties as a service. Each version becomes Apache 2.0 on the date stated in the license, four years after its release at the latest. Until then it is not an OSI-approved open source license.
