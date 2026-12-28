# Production deploy (Hetzner VPS)

The whole system (web app, API and database) runs on one Hetzner VPS with Docker Compose,
using `docker-compose.prod.yml`. The dev setup (`docker-compose.yml`) is unchanged.

```
Browser ─┐                       ┌─ /api/*  ──> api (NestJS) ──> db (PostgreSQL 17)
         ├─HTTPS :443─> caddy ───┤               ^
Phone  ──┘  (:80 redirects)      └─ the rest ──> web (Next.js) ─┘ http://api:3000
            the only published ports         Docker network only
```

| Service | What it does | Published port |
| --- | --- | --- |
| `db` | PostgreSQL 17, data in the named volume `pgdata`. Runs only `db/init/01-roles.sh` on first start | none |
| `migrate` | Runs the TypeORM migrations as `chat_admin`, then exits. Runs on every deploy | none |
| `api` | The NestJS API. Connects as `chat_app` (data only, no schema changes) | none |
| `web` | The Next.js web app. Its server calls the API over the Docker network | none |
| `caddy` | Reverse proxy with HTTPS (`Caddyfile`). `/api/*` goes to `api` with `/api` removed, the rest to `web`. Redirects HTTP to HTTPS | `80`, `443` |

Why only `caddy` publishes ports: ports published by Docker go around UFW. A published
`5432` would be open to the internet even with UFW enabled. Without `ports`, `db`, `api` and
`web` can only be reached by the other containers.

## HTTPS without a domain

There is no domain, so Caddy serves `https://65.109.229.17`. Let's Encrypt issues certificates
for IP addresses, but only with the `shortlived` profile: the certificate is valid about 6 days.
Caddy renews it on its own. Ports 80 and 443 must be open for Let's Encrypt to check the server.

- The certificate lives in the `caddy_data` volume. Never delete it: Let's Encrypt limits how
  many certificates it issues per week.
- `default_sni 65.109.229.17`: clients that connect by IP send no server name (SNI), so Caddy
  must know which certificate to use.
- The API trusts one proxy hop (`trust proxy` in `api/src/setup.ts`), so `req.ip` is the
  client's address and not Caddy's. Needed for rate limiting by IP.
- The mobile app talks to `https://65.109.229.17/api` (see `mobile/README.md`). Socket.io clients
  connect to `https://65.109.229.17` with the option `path: "/api/socket.io/"`.
- Realtime in the browser: `PUBLIC_API_URL: /api` (set in `docker-compose.prod.yml`) tells the web
  app where the socket is. Web and API share the origin, so the browser sends the login cookie with
  the socket handshake, and the API reads the token from it. The API accepts the cookie only from
  pages on `WEB_ORIGIN` (`https://65.109.229.17`, also in `docker-compose.prod.yml`).

## Rate limiting on login and signup

`POST /auth/login` and `POST /auth/signup` allow 10 attempts a minute per client IP each. More
gives `429 Too Many Requests` with "Too many attempts. Please wait a minute and try again.",
which the web and mobile forms show. Other routes are not limited.

- `AUTH_RATE_LIMIT` in `.env` changes the number (optional, 10 if not set). Dev Compose uses
  1000, because the E2E tests log in many times from one address.
- Web requests: the Next.js server sends the browser's address (from Caddy's `X-Forwarded-For`)
  on to the API. Otherwise every web user would share the web container's address.
- The counts are kept in the API's memory (`api/src/auth/rate-limit.guard.ts`). They reset when
  the API restarts. Fine for one API container.

What is different from dev:

- `02-claude-readonly.sql` does not run. The role `claude_ro` has a known password and is dev only.
- All services restart on their own (`restart: unless-stopped`), also after a server reboot.
  `migrate` is the exception: it is a one-off job.
- The project name is `chatapp-prod`, so a local test never touches the dev containers or the dev volume.

## Starting point

The server was set up after "E26 DE Ubuntu_Hetzner_VPS_Student_Handout", parts 1-2:
SSH key login, no root login, UFW enabled, unattended-upgrades. There is no domain, so the
app runs over HTTPS on the server's IP address (see HTTPS without a domain).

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

## 2. Open ports 80 and 443 in UFW

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw status
```

443 is HTTPS. 80 is needed too: Let's Encrypt checks the server on it, and Caddy redirects
it to HTTPS. Do not open 3000 or 5432: nothing should reach them from outside.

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
- `API_URL=http://api:3000` and `COOKIE_SECURE=true`: keep as in the example. The site runs on
  HTTPS, so the login cookie is `Secure`: the browser only sends it over HTTPS.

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
COOKIE_SECURE=true
EOF
chmod 600 .env
```

`EOF` is not quoted, so the shell runs each `$(openssl rand -hex 32)` and writes the result
into the file.

Compose stops with `required variable ... is missing a value` if a value is empty.

The database passwords are set only on the first start, when the volume is empty. Changing
them in `.env` later does not change them in Postgres.

The first build takes a few minutes. Caddy gets the certificate within a minute
(`sudo docker compose -f docker-compose.prod.yml logs caddy` shows "certificate obtained
successfully"). Then open `https://65.109.229.17/` in a browser and sign up.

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
| Outside | The web app answers on `https://<server>/login` with a valid certificate |
| Outside | The API answers on `https://<server>/api/health` |
| Outside | `http://` redirects to `https://` |
| Outside | Ports 5432 (Postgres) and 3000 (API and web) do not answer |
| Server | `db`, `api`, `web` and `caddy` are running |
| Server | `web` reaches the API over the Docker network |
| Server | `chat_app` can read data, but `DROP TABLE messages` is refused ("must be owner"), like in CI |
| Server | The dev-only role `claude_ro` does not exist |
| Server | `db`, `api` and `web` publish no ports, `caddy` publishes only 80 and 443 |

Output from your own computer after the move to HTTPS (22 December 2026). The server
address is replaced by `<server-ip>`:

```
$ scripts/verify-prod.sh <server-ip>
Checks from outside the server
OK    web app answers on https://<server>/login with a valid certificate
OK    API answers on https://<server>/api/health
OK    http:// redirects to https://
OK    Postgres (5432) is not reachable from outside
OK    API and web (3000) are not reachable from outside

All checks passed
```

Output on the server (Hetzner, Ubuntu 26.04) after the update to realtime and group
invites, 28 December 2026:

```
$ sudo scripts/verify-prod.sh --on-server
Checks on the server
OK    db, api, web and caddy are running
OK    web reaches the API over the Docker network
OK    chat_app can read data
OK    chat_app cannot drop a table (least privilege)
OK    dev-only role claude_ro does not exist
OK    db publishes no ports
OK    api publishes no ports
OK    web publishes no ports
OK    caddy publishes only 80 and 443

All checks passed
```

Without `sudo` the script cannot reach Docker, and every check that asks Docker fails.

Run the check from your own computer, not on the server: from the server, traffic to its own
address does not pass the firewall the same way, so the closed-port checks prove less.

## Update to a new version

```bash
git pull
sudo docker compose -f docker-compose.prod.yml up -d --build
```

`migrate` runs again and applies new migrations ("No migrations are pending" if there are
none). The data in the `pgdata` volume stays.

## Make a user admin

Nobody can become admin through the API. Run this on the server, from the repo folder, with the
user's email (the user must exist and log in again afterwards):

```bash
sudo docker compose -f docker-compose.prod.yml exec -T db psql -U chat_admin -d chatapp -v email='someone@example.com' <<'SQL'
UPDATE users SET role = 'admin' WHERE email = :'email';
SQL
```

`UPDATE 1` means done. `chat_admin` owns the schema; the running API (`chat_app`) could also
do it, but the API has no route for it on purpose. To take the role away, run the same with
`role = 'user'`; it takes effect when the user's token expires (at most 1 hour).

## Move an existing HTTP deploy to HTTPS (one time)

For a server that was deployed before Caddy was added. Run on the server, in order:

```bash
cd ~/eksamensprojekt
git pull                                     # brings the Caddyfile and the new compose file

sudo ufw allow 443/tcp                       # 80 is already open
sudo ufw status                              # 22, 80 and 443 allowed, nothing else

sed -i 's/^COOKIE_SECURE=.*/COOKIE_SECURE=true/' .env   # changes only this line, prints nothing

sudo docker compose -f docker-compose.prod.yml up -d --build   # web loses port 80, caddy takes 80 and 443
sudo docker compose -f docker-compose.prod.yml logs caddy | grep -i certificate
```

If the Hetzner Cloud Console has a firewall for the server, allow TCP 443 there too.

Then, from your own computer: `scripts/verify-prod.sh 65.109.229.17`, and on the server:
`sudo scripts/verify-prod.sh --on-server`. Old login cookies were not `Secure`, so log in again.

## Backup and restore

Backup, from the repo folder (custom format, compressed):

```bash
sudo -v    # log in to sudo first, so it does not ask in the middle of the dump
sudo docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U postgres -d chatapp --format=custom < /dev/null > backup-$(date +%F).dump
chmod 600 backup-*.dump    # the dump contains password hashes
ls -l backup-*.dump        # should be some KB, not 0 bytes
```

`< /dev/null` matters: `exec` reads from the terminal while it runs, so without it the command
can wait forever, and lines pasted after it go to the container instead of the shell. Run the
commands one at a time and wait for the prompt.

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
| Login works, but you are sent back to `/login` | The site was opened on `http://`, or `COOKIE_SECURE` is wrong. Use `https://` |
| The browser warns about the certificate | Caddy has no Let's Encrypt certificate yet. Read `logs caddy`. Often 80 or 443 is closed in UFW or in the Hetzner firewall |
| `429 Too many attempts` on login | More than `AUTH_RATE_LIMIT` attempts in a minute from one IP. Wait a minute |
| Changed a DB password in `.env`, now nothing connects | Passwords are only set on the first start. Change them in Postgres with `ALTER ROLE` too |

## Known limitations

- **No domain.** The site is reached by IP address. If the server gets a new IP, change it in
  the `Caddyfile` (two places), in `WEB_ORIGIN` in `docker-compose.prod.yml` and in the mobile
  app's `EXPO_PUBLIC_API_URL`.
- One server, no automatic backup. Take a backup before every update.
- **Rate limit per IP address.** A client with many addresses (an IPv6 network has billions) gets
  a new counter for each one. It stops a simple password-guessing script, not a determined attacker.
