#!/bin/sh
set -e
cd "$(dirname "$0")/.."

scripts/supabase.sh start --runtime native \
  --exclude functions,studio,analytics,pooler,mail >/dev/null
[ -s .supabase/stack ] ||
  scripts/supabase.sh status | sed -n 's/.*"identity":{"id":"\([^"]*\)".*/\1/p' >.supabase/stack
scripts/supabase.sh migration up >/dev/null
scripts/supabase.sh status --env --output-format text \
  --override-name API_URL=EXPO_PUBLIC_SUPABASE_URL \
  --override-name PUBLISHABLE_KEY=EXPO_PUBLIC_SUPABASE_KEY \
  | grep '^EXPO_PUBLIC_' >.env.local.new
mv .env.local.new .env.local
echo "Database is running."
