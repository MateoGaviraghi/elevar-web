#!/bin/bash
# Compila y sirve con el motor de Cloudflare en http://localhost:3110, contra el backend local (8011). Ver README.md.
set -e
REPO=$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))
MSYS_NO_PATHCONV=1 docker run --rm --name elevar-cf-local -p 127.0.0.1:3110:8787 -v elevar-cf:/work -v "$REPO:/src:ro" \
  node:24-bookworm bash /src/tools/cloudflare/compilar.sh local
