#!/usr/bin/env bash
# Copies the database and the photos off the server: a dump of PostgreSQL and
# an archive of the photos, sent to the restic repository of backup.env
# (Cloudflare R2), encrypted. Keeps 7 daily, 4 weekly and 6 monthly copies.
# Run every night by cron (deploy/README.md), and before each update.
set -euo pipefail

deploy_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$deploy_dir"
[ -f backup.env ] || { echo "backup.env is missing (copy backup.env.example)" >&2; exit 1; }

# A fixed folder, so restic sees each night's copy as a new version of it.
stage="${CORNERGOOD_BACKUP_STAGE:-$HOME/cornergood-backup}"
mkdir -p "$stage"
chmod 700 "$stage"

restic() {
  docker run --rm -i \
    --env-file "$deploy_dir/backup.env" \
    -v "$stage:/backup" \
    -v cornergood-restic-cache:/root/.cache/restic \
    restic/restic:0.18.0 "$@"
}

echo "== $(date -u +%FT%TZ) Database"
# --format=custom: compressed, restored with pg_restore (restore-check.sh).
docker compose exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > "$stage/cornergood.dump.part"
mv "$stage/cornergood.dump.part" "$stage/cornergood.dump"
[ -s "$stage/cornergood.dump" ] || { echo "Empty database dump" >&2; exit 1; }

echo "== Photos"
docker compose exec -T api tar -C /data/media -cf - . > "$stage/media.tar.part"
mv "$stage/media.tar.part" "$stage/media.tar"

echo "== Sending"
if ! docker image inspect restic/restic:0.18.0 >/dev/null 2>&1; then
  echo "(first run: downloading restic)"
  docker pull --quiet restic/restic:0.18.0 >/dev/null
fi
# The first run creates the repository. restic says 10 when there is none;
# any other failure (address, key, password) is shown and stops here.
status=0
restic cat config >/dev/null || status=$?
if [ "$status" -eq 10 ]; then
  echo "(no repository yet: creating it)"
  restic init
elif [ "$status" -ne 0 ]; then
  echo "Cannot open the backup repository: check backup.env (message above)" >&2
  exit 1
fi
restic backup /backup --host cornergood --tag nightly --quiet
restic forget --host cornergood --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune --quiet

# On Sundays, restic reads back part of what is stored, to catch damage.
if [ "$(date +%u)" = 7 ]; then
  echo "== Checking the repository"
  restic check --read-data-subset=5%
fi

restic snapshots --host cornergood --latest 1 --compact
echo "== Done"
