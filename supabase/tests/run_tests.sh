#!/usr/bin/env bash
# Runs schema.sql (twice, to prove it is re-runnable) and the security tests
# against a LOCAL PostgreSQL. Usage: PGHOST=... PGPORT=... PGUSER=postgres ./run_tests.sh
set -eo pipefail
cd "$(dirname "$0")"
DB=volunteer_portal_test
psql -q -c "drop database if exists $DB" -c "create database $DB" postgres
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase_stub.sql
psql -q -v ON_ERROR_STOP=1 -d $DB -f ../schema.sql 2>&1 | grep -v NOTICE || true
psql -q -v ON_ERROR_STOP=1 -d $DB -f ../schema.sql 2>&1 | grep -v NOTICE || true
psql -q -t -A -v ON_ERROR_STOP=1 -d $DB -f security_tests.sql 2>&1 | grep -E "PASS|FAIL|ERROR|PASSED" | sed "s/^psql:[^ ]* //"
