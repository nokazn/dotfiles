#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../unix"
grep '^\.claude/' ../modules/files/files.txt | xargs cp -r --parents -t "${HOME}"
