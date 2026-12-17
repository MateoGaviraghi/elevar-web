# Servicios (`/servicios` y `/servicios/<slug>`) — sitio público

Versión «Bandas» (2026-11-03), con los cinco servicios de Laura de la revisión 2.0 (2026-12-16). Código: `components/servicios/servicios.tsx` (`ServiciosListado`, `ServicioDetalle`) y los datos en `lib/servicios.ts`. No necesita el backend.

## Cómo se prueba

1. Recorrido: `MSYS_NO_PATHCONV=1 node recorrer-sitio.mjs --salida "$EV" --rutas /servicios,/servicios/implementacion-y-gestion,/servicios/acreditacion-iso-17025,/servicios/asistencia-tecnica,/servicios/metrologia-legal,/servicios/auditorias-internas`.
2. Redirecciones: `curl -s -o /dev/null -w "%{http_code} %{redirect_url}"` sobre `/servicios/implementacion-normativa` y `/servicios/gestion` (308 a `/servicios/implementacion-y-gestion`) y `/servicios/formacion-profesional` (308 a `/formacion`).
3. El menú: a 1440, pasar el mouse por «Servicios» no abre ningún panel y el click lleva a `/servicios`; a 375, en el menú del celular «Servicios» es un link sin «+».

## Qué comprobar

- **Listado:** el rótulo «Servicios», el título «En ELEVAR brindamos soluciones integrales…» y debajo la segunda oración de Laura. La lista de la portada tiene cinco servicios en este orden: Implementación y gestión de sistemas de calidad, Acreditación de laboratorios, Asistencia técnica, Metrología legal, Auditorías. Cada uno lleva a su banda (`#<id>`).
- **Bandas:** una por servicio, blanco y tinta alternados; cada una con su pictograma, nombre, la primera oración de Laura, hasta tres puntos de «qué incluye» (Metrología legal no tiene) y «Ver el servicio».
- **Página de un servicio:** en la portada, el nombre y la primera oración de Laura; «Qué incluye» solo si el servicio tiene puntos (Metrología legal no lo muestra). En «Enfoque», el resto del párrafo de Laura en grande y, al costado, los textos de elevar.com.ar; Metrología legal no tiene textos y va a una sola columna. «Implementación y gestión» muestra dos bloques sobre tinta: «Nuestras implementaciones tienen estas ventajas» y «Ofrecemos acompañamiento en». «Otros servicios» muestra cuatro, en una fila a 1440.
- **Inicio** (`/`): «Nuestros servicios» con los mismos cinco nombres y párrafos; el quinto, centrado desde 768.
- **Pie de página:** la columna «Servicios» con los cinco, que abren su página.

## Lo que no prueba

- Un celular real ni Safari.
- La foto y el pictograma de Metrología legal son de muestra hasta que Laura mande los suyos.
