#!/bin/sh
# Keeps the local database files in this folder instead of ~/.supabase.
cd "$(dirname "$0")/.." || exit 1
export SUPABASE_HOME="$PWD/.supabase" SUPABASE_TELEMETRY_DISABLED=1
exec npx supabase "$@"
