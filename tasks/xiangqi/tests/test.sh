#!/bin/sh
set -eu
tests=$(cd "$(dirname "$0")" && pwd)
cd "${RB_APP:-/app}"
node "$tests/verify.cjs"
