# Production deploy (Hetzner VPS)

The whole system (web app, API and database) runs on one Hetzner VPS with Docker Compose,
using `docker-compose.prod.yml`. The dev setup (`docker-compose.yml`) is unchanged.

```
Browser ──HTTP :80──> web (Next.js) ──http://api:3000──> api (NestJS) ──> db (PostgreSQL 17)
                      the only published port      Docker network only        Docker network only
```

| Service | What it does | Published port |
| --- | --- | --- |
| `db` | PostgreSQL 17, data in the named volume `pgdata`. Runs only `db/init/01-roles.sh` on first start | none |
| `migrate` | Runs the TypeORM migrations as `chat_admin`, then exits. Runs on every deploy | none |
| `api` | The NestJS API. Connects as `chat_app` (data only, no schema changes) | none |
| `web` | The Next.js web app. Its server calls the API; the browser never does | `80` |

Why only `web` publishes a port: ports published by Docker go around UFW. A published
`5432` would be open to the internet even with UFW enabled. Without `ports`, `db` and `api` can
only be reached by the other containers.

What is different from dev:

- `02-claude-readonly.sql` does not run. The role `claude_ro` has a known password and is dev only.
- The seed does not run automatically. All seed users share one known password.
- All services restart on their own (`restart: unless-stopped`), also after a server reboot.
  `migrate` is the exception: it is a one-off job.
- The project name is `chatapp-prod`, so a local test never touches the dev containers or the dev volume.

## Starting point

The server was set up after "E26 DE Ubuntu_Hetzner_VPS_Student_Handout", parts 1-2:
SSH key login, no root login, UFW enabled, unattended-upgrades. There is no domain, so the
app runs over HTTP on the server's IP address.

The server runs Ubuntu 26.04 LTS. The handout is written for 24.04, but Docker's apt
repository supports 26.04 and the commands below work unchanged.

All commands below run on the server as your normal user, from the repo folder unless stated.
Docker runs with `sudo`: the handout recommends not adding the user to the `docker` group,
because that group gives root access without a password.

## 1. Install Docker Engine and the Compose plugin

From Docker's official apt repository, as in the handout's part 3 (steps 11-13). Not the
convenience script. If the handout differs from this, follow the handout.

```bash
# Docker's GPG key and apt repository
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Docker Engine and the Compose plugin
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Check
sudo docker run --rm hello-world
sudo docker compose version
```

## 2. Open port 80 in UFW

```bash
sudo ufw allow 80/tcp
sudo ufw status
```

Only 80. Not 443, because there is no HTTPS yet. Do not open 3000 or 5432: nothing should
reach them from outside.

## 3. First deploy

```bash
git clone https://github.com/adje0001/eksamensprojekt.git
cd eksamensprojekt

cp .env.production.example .env
nano .env          # fill in every value, see below
chmod 600 .env     # only your user can read the secrets

sudo docker compose -f docker-compose.prod.yml up -d --build
sudo docker compose -f docker-compose.prod.yml ps
```

Filling in `.env`:

- `POSTGRES_PASSWORD`, `DB_ADMIN_PASSWORD`, `DB_APP_PASSWORD`, `JWT_SECRET`: a new long random
  value for each, made with `openssl rand -hex 32`. Never reuse the dev values.
- `API_URL=http://api:3000` and `COOKIE_SECURE=false`: keep as in the example (see Known limitations).

Alternative to `nano`, used on our server: create `.env` with random values in one go, so
nobody ever sees the secrets on screen. Run it instead of the `cp` and `nano` lines:

```bash
umask 077          # the new file is readable only by your user
cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
DB_ADMIN_PASSWORD=$(openssl rand -hex 32)
DB_APP_PASSWORD=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
API_URL=http://api:3000
COOKIE_SECURE=false
EOF
chmod 600 .env
```

`EOF` is not quoted, so the shell runs each `$(openssl rand -hex 32)` and writes the result
into the file.

Compose stops with `required variable ... is missing a value` if a value is empty.

The database passwords are set only on the first start, when the volume is empty. Changing
them in `.env` later does not change them in Postgres.

The first build takes a few minutes. Then open `http://<server-ip>/` in a browser and sign up.

## 4. Check the deploy

Run `scripts/verify-prod.sh` in two places:

```bash
# On your own computer, from the repo folder
scripts/verify-prod.sh <server-ip>

# On the server, from the repo folder
sudo scripts/verify-prod.sh --on-server
```

The check from outside takes under 15 seconds, also from a Mac. UFW drops packets to closed
ports without replying, so the script gives up after 3 seconds per port (`nc -G 3` on macOS,
`nc -w 3` on Linux).

| Where | Check |
| --- | --- |
| Outside | The web app answers on `http://<server>/login` |
| Outside | Ports 5432 (Postgres) and 3000 (API) do not answer |
| Server | `db`, `api` and `web` are running |
| Server | `web` reaches the API over the Docker network |
| Server | `chat_app` can read data, but `DROP TABLE messages` is refused ("must be owner"), like in CI |
| Server | The dev-only role `claude_ro` does not exist |
| Server | `db` and `api` publish no ports |

Output from the first deploy (Hetzner, Ubuntu 26.04, Docker Compose v5.8.1, 4 December 2026).
The server address is replaced by `<server-ip>`:

```
$ sudo scripts/verify-prod.sh --on-server
Checks on the server
OK    db, api and web are running
OK    web reaches the API over the Docker network
OK    chat_app can read data
OK    chat_app cannot drop a table (least privilege)
OK    dev-only role claude_ro does not exist
OK    db publishes no ports
OK    api publishes no ports

All checks passed
```

```
$ scripts/verify-prod.sh <server-ip>
Checks from outside the server
OK    web app answers on http://<server>/login
OK    Postgres (5432) is not reachable from outside
OK    API (3000) is not reachable from outside

All checks passed
```

## Optional: demo data

The seed fills the database with 20 users, conversations and messages. Run it once, by hand:

```bash
sudo docker compose -f docker-compose.prod.yml exec -T db \
  psql -U chat_admin -d chatapp -v ON_ERROR_STOP=1 < db/seed/seed.sql
```

> **Warning:** the seed starts with `TRUNCATE`, so it **deletes all existing users,
> conversations and messages**. And every seed user has the same password, which is in the
> repo (`db/seed/seed.sql`). Fine for an exam demo, not for real users.

## Update to a new version

```bash
git pull
sudo docker compose -f docker-compose.prod.yml up -d --build
```

`migrate` runs again and applies new migrations ("No migrations are pending" if there are
none). The data in the `pgdata` volume stays.

## Backup and restore

Backup, from the repo folder (custom format, compressed):

```bash
sudo docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U postgres -d chatapp --format=custom > backup-$(date +%F).dump
chmod 600 backup-*.dump    # the dump contains password hashes
```

Copy it off the server, e.g. from your own computer: `scp <user>@<server-ip>:eksamensprojekt/backup-*.dump .`

Restore (replaces the current data with the backup):

```bash
sudo docker compose -f docker-compose.prod.yml stop api web
sudo docker compose -f docker-compose.prod.yml exec -T db \
  pg_restore -U postgres -d chatapp --clean --if-exists < backup-YYYY-MM-DD.dump
sudo docker compose -f docker-compose.prod.yml start api web
```

The dump keeps the table owner (`chat_admin`) and the rights of `chat_app`, so least
privilege still holds after a restore. Tested locally: data deleted, restored, rights unchanged.

## Troubleshooting

```bash
sudo docker compose -f docker-compose.prod.yml ps            # status and health of each service
sudo docker compose -f docker-compose.prod.yml logs api      # API logs (also: db, migrate, web)
sudo docker compose -f docker-compose.prod.yml logs -f web   # follow the web logs live
sudo docker compose -f docker-compose.prod.yml restart api   # restart one service
```

| Symptom | Likely cause |
| --- | --- |
| `required variable ... is missing a value` | A value in `.env` is empty, or `.env` is not in the repo folder |
| `migrate` exited with an error | Read `logs migrate`. Often a wrong `DB_ADMIN_PASSWORD` |
| `api` is not healthy | Read `logs api`. Often a wrong `DB_APP_PASSWORD` or `JWT_SECRET` |
| Login works, but you are sent back to `/login` | `COOKIE_SECURE` is not `false` while the site runs on HTTP |
| Changed a DB password in `.env`, now nothing connects | Passwords are only set on the first start. Change them in Postgres with `ALTER ROLE` too |

## Known limitations

- **HTTP only.** There is no domain, so no HTTPS certificate. Passwords and the login cookie
  travel unencrypted between the browser and the server. That is acceptable for an exam demo,
  but not for real users.
- For the same reason the cookie cannot be `Secure` (browsers drop secure cookies on plain
  HTTP, so login would fail). `COOKIE_SECURE=false` allows that. It is still `httpOnly` and `sameSite=lax`.
- **Next step:** a domain pointing to the server and Caddy in front of `web`. Caddy gets a
  Let's Encrypt certificate on its own. Then open 443 in UFW, publish 80/443 from Caddy
  instead of `web`, and set `COOKIE_SECURE=true`.
- One server, no automatic backup. Take a backup before every update.
