#!/bin/sh
# Keeps the local database files in this folder instead of ~/.supabase.
cd "$(dirname "$0")/.." || exit 1
export SUPABASE_HOME="$PWD/.supabase" SUPABASE_TELEMETRY_DISABLED=1

# Supabase makes a new empty database for every git branch. Stick to the first one.
if [ -s .supabase/stack ]; then
  SUPABASE_STACK=$(cat .supabase/stack)
  export SUPABASE_STACK
fi
exec npx supabase "$@"
