# Inicio del sitio (`/`)

Hoy la ficha cubre dos secciones.

## «Nuestros servicios»

`components/home/servicios/apiladas.tsx` y su `.module.css`; datos en `components/home/services.tsx`, textos en `lib/servicios.ts`.

- **Qué hace:** la sección queda quieta bajo el header y las cinco tarjetas suben de a una y se apilan. El logo de cada servicio sube rodando hasta la unión entre el color y la foto; nombre, frase y botón entran a su tiempo. Con mouse, foto y logo acompañan la mano. En compu, los cinco logos de arriba llevan a cada tarjeta.
- **Menos movimiento, sin JS o menos de 560 px de alto:** las cinco una abajo de la otra.
- **Un solo número manda** (`e.p`, la tarjeta de adelante) y `pintar()` escribe todo. Si se cambian `ANTES`, `PASO` o `MUEVE`, cambiar también `QUIETA` en el script.
- **Prueba:** `node acciones-servicios.mjs --salida "$EV" --solo ancho` y `--solo celular`: cada tarjeta entera y completa bajando y subiendo, saltos a mitad de camino, nada pisa los textos (logo, WhatsApp, volver arriba), logos de arriba, Tab, links, desborde y las versiones quietas.
- **Mirar a ojo:** el cruce entre dos tarjetas, cuadro por cuadro, y los bordes de las de atrás.
- **Fotos y el logo de metrología:** de muestra.

## «Cuatro formas de capacitarte»

`components/home/formas/mosaico.tsx`; datos en `components/home/modalities.tsx`.

- **Qué hace:** cuatro fotos teñidas con cortes en diagonal. Entra una sola y se parte en cuatro. Con el mouse, los cortes se corren. Al tocar una, crece, vuelve a sus colores y muestra la descripción, hasta tres cursos y el link a la lista; las otras quedan como franjas y se puede pasar directo a ellas. Se cierra con «Cerrar», con Escape o tocándola de nuevo. En el celular son cuatro franjas.
- **Con 0 cursos** la modalidad muestra su aviso (e-books) o solo el link: tiene que verse bien igual.
- **Fotos:** `public/assets/formas/<foto>.webp` y `<foto>-color.webp`. La teñida es un archivo: teñir en vivo congelaba la pantalla al abrir.
- **Prueba:** `node acciones-formas.mjs --salida "$EV"` (mouse, clic, franja, Cerrar, Tab, Escape, destinos de los links, toque a 375, menos movimiento, y que en el borde no quede un hilito punteado).
- **Mirar a ojo:** que se separe de la banda de arriba (blanco de los dos lados) y que el nombre de cada franja se lea entero a 1366 × 650 y a 768.
- **Avisos falsos del recorrido:** «se sale de la pantalla» en textos de fotos cerradas (están ocultos).
