#!/usr/bin/env bash
# Proves that the latest backup can be restored, without touching production:
# fetches it from the restic repository, loads the dump into a throwaway
# PostGIS container, and counts what came back. Run it once a month, and
# after any change to the backups (deploy/README.md).
set -euo pipefail

deploy_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$deploy_dir"
[ -f backup.env ] || { echo "backup.env is missing (copy backup.env.example)" >&2; exit 1; }

work="$(mktemp -d)"
container="cornergood-restore-check"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

echo "== Fetching the latest backup"
docker run --rm \
  --env-file "$deploy_dir/backup.env" \
  -v "$work:/restore" \
  -v cornergood-restic-cache:/root/.cache/restic \
  restic/restic:0.18.0 restore latest --host cornergood --target /restore --quiet
dump="$work/backup/cornergood.dump"
photos="$work/backup/media.tar"
[ -s "$dump" ] || { echo "No database dump in the latest backup" >&2; exit 1; }
[ -f "$photos" ] || { echo "No photo archive in the latest backup" >&2; exit 1; }

echo "== Loading it into a throwaway database"
docker run -d --name "$container" -e POSTGRES_PASSWORD=restore-check \
  postgis/postgis:16-3.4 >/dev/null
# The image starts PostgreSQL once to set it up, then restarts it: wait for
# the end of that setup, not merely for a first answer.
ready=""
for attempt in $(seq 1 60); do
  if docker logs "$container" 2>&1 | grep -q 'PostgreSQL init process complete' &&
    docker exec "$container" pg_isready -U postgres -q; then
    ready=1
    break
  fi
  sleep 2
done
[ -n "$ready" ] || { echo "The throwaway database did not start" >&2; exit 1; }
# Roles and grants belong to production; only the data matters here.
docker exec "$container" createdb -U postgres restored
docker exec -i "$container" pg_restore -U postgres -d restored \
  --no-owner --no-privileges --exit-on-error < "$dump"

echo "== What came back"
docker exec "$container" psql -U postgres -d restored -Atc "
  SELECT 'accounts:      ' || count(*) FROM users;
  SELECT 'listings:      ' || count(*) FROM establishments;
  SELECT 'photo records: ' || count(*) FROM media;
  SELECT 'communes:      ' || count(*) FROM communes;
  SELECT 'categories:    ' || count(*) FROM categories;
  SELECT 'migrations:    ' || count(*) FROM kysely_migration;"
echo "photo files:   $(tar -tf "$photos" | grep -c '\.webp$' || true)"
echo "== The backup restores. Compare the counts with production."
