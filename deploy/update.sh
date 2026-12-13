#!/usr/bin/env bash
# Puts the server on the latest main: code, images, migrations, containers.
# Run by hand (./update.sh) or by GitHub Actions over SSH (deploy.yml), whose
# key may run this script and nothing else (deploy/README.md).
set -euo pipefail

# One update at a time: GitHub retries the SSH connection (deploy.yml), and
# a run cut off by the network may still be going here.
exec 9>/tmp/cornergood-update.lock
if ! flock -w 1800 9; then
  echo "Another update has been running for 30 minutes" >&2
  exit 1
fi

deploy_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$deploy_dir/.."

echo "== Code"
git fetch --quiet origin main
git merge --ff-only origin/main
git log -1 --format='%h %s'

cd "$deploy_dir"

echo "== Images"
docker compose build --quiet

# A copy before the schema changes, when backups are set up.
if [ -f backup.env ]; then
  echo "== Backup before migrating"
  ./backup.sh
fi

echo "== Migrations"
docker compose run --rm api npm run --silent db:migrate

echo "== Containers"
docker compose up -d --remove-orphans

echo "== Health"
for attempt in $(seq 1 30); do
  if docker compose exec -T api node -e \
    "fetch('http://localhost:3001/api/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
    echo "API healthy"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done
echo "API not healthy after 60 s: docker compose logs api" >&2
exit 1
