# Inicio del sitio (`/`)

Hoy la ficha cubre una sección: **«Cuatro formas de capacitarte»** (`components/home/formas/mosaico.tsx`, datos en `components/home/modalities.tsx`).

- **Qué hace:** cuatro fotos teñidas con cortes en diagonal. Entra una sola y se parte en cuatro. Con el mouse, los cortes se corren. Al tocar una, crece, vuelve a sus colores y muestra la descripción, hasta tres cursos y el link a la lista; las otras quedan como franjas y se puede pasar directo a ellas. Se cierra con «Cerrar», con Escape o tocándola de nuevo. En el celular son cuatro franjas.
- **Con 0 cursos** la modalidad muestra su aviso (e-books) o solo el link: tiene que verse bien igual.
- **Fotos:** `public/assets/formas/<foto>.webp` y `<foto>-color.webp`. La teñida es un archivo: teñir en vivo congelaba la pantalla al abrir.
- **Prueba:** `node acciones-formas.mjs --salida "$EV"` (mouse, clic, franja, Cerrar, Tab, Escape, destinos de los links, toque a 375, menos movimiento, y que en el borde no quede un hilito punteado).
- **Mirar a ojo:** que se separe de la banda de arriba (blanco de los dos lados) y que el nombre de cada franja se lea entero a 1366 × 650 y a 768.
- **Avisos falsos del recorrido:** «se sale de la pantalla» en textos de fotos cerradas (están ocultos).
