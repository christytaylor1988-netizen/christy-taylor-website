#!/bin/sh
set -eu
export MALLOC_ARENA_MAX=2 MALLOC_TRIM_THRESHOLD_=65536
exec gunicorn service:app -b "0.0.0.0:${PORT:-10000}" -w 1 --threads 4 --timeout 115 --log-level critical --error-logfile /dev/null
