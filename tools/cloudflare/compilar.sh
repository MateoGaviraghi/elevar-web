#!/bin/bash
# Corre DENTRO de un contenedor Linux (ver README.md). Copia el repo sin ningún archivo .env, compila para
# Cloudflare y, según el modo, prueba en local o publica.
#   compilar.sh local     -> sirve en el puerto 8787 contra el backend de esta computadora (8011)
#   compilar.sh publicar  -> compila contra el backend de producción y publica el Worker `elevar`
set -eo pipefail
MODO=${1:?falta el modo: local o publicar}
PRODUCCION=https://backend-production-fe599.up.railway.app

mkdir -p /work/repo && cd /work/repo
find . -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +
cd /src
tar --exclude=./node_modules --exclude=./.next --exclude=./.open-next --exclude=./.git --exclude=./.claude --exclude=./.wrangler \
    --exclude=./test-results --exclude=./playwright-report --exclude='.env*' --exclude='.dev.vars*' -cf - . | tar -xf - -C /work/repo
cd /work/repo
if find . -path ./node_modules -prune -o -name '.env*' -print | grep -q .; then echo "hay un .env en la copia: no sigo"; exit 1; fi

command -v pnpm >/dev/null || npm i -g pnpm@12.3.4 >/dev/null 2>&1
pnpm install --frozen-lockfile 2>&1 | tail -1

# Van dentro del código del navegador: son públicas, no secretos.
export NEXT_PUBLIC_STRIPE_ENABLED=true
if [ "$MODO" = local ]; then
  # El backend de la computadora se ve como localhost:8011 también desde acá adentro.
  node -e 'require("net").createServer(s=>{const d=require("net").connect(8011,"host.docker.internal");s.pipe(d).pipe(s);s.on("error",()=>d.destroy());d.on("error",()=>s.destroy())}).listen(8011)' &
  sleep 1
  export NEXT_PUBLIC_API_URL=http://localhost:8011
else
  export NEXT_PUBLIC_API_URL=$PRODUCCION
fi

npx opennextjs-cloudflare build

if [ "$MODO" = local ]; then
  printf 'PANEL_API_URL=http://localhost:8011\nPANEL_PUENTE_CLAVE=clave-solo-local-de-prueba\n' > .dev.vars
  npx opennextjs-cloudflare populateCache local
  exec npx wrangler dev --ip 0.0.0.0 --port 8787
fi

CLOUDFLARE_API_TOKEN=$(grep '^oauth_token' /wcfg/default.toml | sed 's/.*= *"\(.*\)"/\1/')
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID=3e415a167ece4eaf2699847d5b1b8345
npx opennextjs-cloudflare deploy
