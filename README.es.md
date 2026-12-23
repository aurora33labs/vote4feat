![VOTE4FEATURES: tu equipo decide qué sigue](docs/img/cover.es.png)

<p align="center"><a href="README.md">English</a> · <b>Español</b></p>

<p align="center"><a href="https://ko-fi.com/aurora33"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Apóyanos en Ko-fi" height="36"></a></p>

# VOTE4FEATURES

Un tablero de votación para tu equipo. Las personas proponen funciones para las herramientas que ya usan, o herramientas nuevas, y votan con una cantidad limitada de votos. Así se ve qué importa de verdad.

![Cómo funciona: propones una idea, votas con un presupuesto limitado y sigues el roadmap](docs/img/how-it-works.es.png)

## Instálalo con un prompt

Pega esto en un agente de IA que pueda ejecutar comandos en tu computadora (Claude Code, Codex, Gemini CLI…):

```text
Instala VOTE4FEATURES en mi computadora desde GitHub siguiendo paso a paso https://github.com/aurora33labs/vote4feat/blob/main/INSTALL.md. Antes de ejecutar cada comando, explícame qué hará y pídeme confirmación. Al terminar, abre la app para que yo cree la cuenta de administrador. Háblame en español.
```

## Instálalo a mano

Necesitas [Node.js 22.12 o posterior](https://nodejs.org/es/download), [Docker](https://docs.docker.com/get-docker/) (para la base de datos) y Git.

```bash
git clone https://github.com/aurora33labs/vote4feat && cd vote4feat
docker run -d --name vote-features-db --restart unless-stopped -e POSTGRES_USER=voteapp -e POSTGRES_PASSWORD=voteapp -e POSTGRES_DB=vote_features -p 127.0.0.1:5544:5432 -v vote-features-data:/var/lib/postgresql/data postgres:16-alpine
cp .env.example .env
```

Abre `.env` y cambia dos valores: un texto largo y aleatorio en `BETTER_AUTH_SECRET` y tu correo en `SUPER_ADMIN_EMAIL`. Después:

```bash
npm ci
npx tsx --env-file=.env src/db/migrate.ts
npm run build
node --env-file=.env dist/server/entry.mjs
```

Abre <http://localhost:4321/register> y crea tu cuenta de inmediato: la primera persona que se registra queda como administradora.

## Lo que incluye

![Funciones: presupuesto de votos, roadmap público, comentarios, ideas parecidas, reglas de acceso y panel de administración](docs/img/features.es.png)

La app está en español e inglés.

## Ajustes

Todo esto se cambia en **/admin**, sin reiniciar:

- Entrar con contraseña, con un enlace por correo, o votar como invitado solo con un nombre.
- Registro limitado a los dominios de correo de tu empresa.
- Votos por herramienta (10 por defecto) y para herramientas nuevas (5 por defecto).

Los enlaces por correo necesitan una llave de [Resend](https://resend.com) en `RESEND_API_KEY`. Sin ella, el enlace solo aparece en el registro del servidor.

## Ponlo en internet

En [Railway](https://railway.com), crea un proyecto desde este repositorio y agrega una base de datos PostgreSQL. Usa `npm start` como comando de inicio, que también actualiza la base de datos, y estas variables:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | La de tu servicio PostgreSQL |
| `BETTER_AUTH_SECRET` | Un texto largo y aleatorio |
| `BETTER_AUTH_URL`, `PUBLIC_APP_URL` | La dirección pública de la app |
| `SUPER_ADMIN_EMAIL` | Tu correo |
| `HOST` | `0.0.0.0` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Opcionales, para enviar correos |

Crea tu cuenta en cuanto esté en línea: la primera persona que se registra queda como administradora.

## Desarrollo

```bash
npx tsx --env-file=.env src/db/seed.ts                               # herramientas y funciones de ejemplo
node --env-file=.env node_modules/astro/bin/astro.mjs dev --port 4321   # servidor de desarrollo
```

Hecho con Astro, React, Tailwind CSS, Drizzle ORM, PostgreSQL y Better Auth. Después de cambiar `src/db/schema.ts`, `npm run db:generate` crea la migración; necesita `DATABASE_URL` en el entorno.

## Apoya el proyecto

VOTE4FEATURES es gratis para tu equipo. Si te sirve, [invítanos un café en Ko-fi](https://ko-fi.com/aurora33).

## Licencia

[Business Source License 1.1](LICENSE). Puedes usarlo, modificarlo y alojarlo gratis, para ti o dentro de tu organización. No puedes venderlo ni ofrecerlo a terceros como servicio. Cada versión pasa a Apache 2.0 en la fecha que indica la licencia, a más tardar cuatro años después de publicarse. Hasta entonces no es una licencia open source aprobada por la OSI.
