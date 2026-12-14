# Publicar en Cloudflare

El sitio y el panel corren en el Worker `elevar` (cuenta «Nodotech») con `@opennextjs/cloudflare`. El backend sigue en
Railway. **Mergear a `main` no publica:** hay que correr el script.

El adaptador no compila en Windows con pnpm, así que se compila y se publica desde un contenedor Linux. El script copia
el repo sin ningún archivo `.env`.

## Publicar

Desde Git Bash, con Docker prendido y parado en `frontend/` en `main` limpio:

```bash
npx wrangler whoami   # renueva la sesión; si no hay, npx wrangler login
bash tools/cloudflare/publicar.sh
```

## Probar antes con el motor de Cloudflare

Con el backend local en el 8011, `bash tools/cloudflare/probar-local.sh` deja el sitio en `http://localhost:3110`.

## Volver atrás

`npx wrangler versions list` y `npx wrangler rollback <versión>`. No cambia los secretos ni el backend.

## Configuración

- `wrangler.jsonc`: nombre, caché R2 `elevar-cache`, cola de actualización y la dirección del backend.
- Secreto del Worker: `PANEL_PUENTE_CLAVE`, con el mismo valor que en Railway (`npx wrangler secret put PANEL_PUENTE_CLAVE`).
  Si no coinciden, todos los ingresos al panel se cuentan con la misma IP.
- Si cambia la dirección del sitio, en Railway van `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` y `FRONTEND_URL`.
- Registros: panel de Cloudflare › Workers › `elevar` › Logs.
