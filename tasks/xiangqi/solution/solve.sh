#!/bin/sh
set -eu
cd "${RB_APP:-/app}"
cp "${RB_SOLUTION:-/solution}/policy.cjs" ./policy.cjs
node run.cjs
