#!/bin/sh
cd "$(dirname "$0")/.." || exit 1
scripts/db.sh || exit 1

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
failed=0

npx tsc --noEmit >"$logs/types" 2>&1 & types=$!
npx eslint src tests --max-warnings 0 >"$logs/lint" 2>&1 & lint=$!
npx jest >"$logs/screens" 2>&1 & screens=$!
npm run test:db >"$logs/database" 2>&1 & database=$!

for step in types lint screens database; do
  eval "pid=\$$step"
  if wait "$pid"; then
    echo "ok    $step"
  else
    echo "FAIL  $step"
    cat "$logs/$step"
    failed=1
  fi
done
exit $failed
