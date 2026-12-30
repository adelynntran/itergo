#!/bin/sh
set -e
cd "$(dirname "$0")/.."

scripts/supabase.sh start --runtime native \
  --exclude functions,studio,analytics,pooler,mail,storage,realtime >/dev/null
scripts/supabase.sh migration up >/dev/null
scripts/supabase.sh status --env --output-format text \
  --override-name API_URL=EXPO_PUBLIC_SUPABASE_URL \
  --override-name PUBLISHABLE_KEY=EXPO_PUBLIC_SUPABASE_KEY \
  | grep '^EXPO_PUBLIC_' >.env.local.new
mv .env.local.new .env.local
echo "Database is running."
