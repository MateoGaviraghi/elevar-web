#!/bin/bash
# Compila y publica el Worker `elevar`. Ver README.md.
set -e
REPO=$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))
SESION="$(cygpath -m "$APPDATA")/xdg.config/.wrangler/config"
MSYS_NO_PATHCONV=1 docker run --rm -v elevar-cf:/work -v "$REPO:/src:ro" -v "$SESION:/wcfg:ro" \
  node:24-bookworm bash /src/tools/cloudflare/compilar.sh publicar
