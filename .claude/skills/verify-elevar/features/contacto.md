# Contacto: el formulario que abre WhatsApp

Rutas: `/contacto` y el final del Inicio (`components/home/contact.tsx`).

**Qué hace.** Revisa los campos; si están bien, abre WhatsApp al número de ELEVAR con la consulta escrita y, a la vez, la guarda en el panel. Queda la tarjeta (`components/common/aviso-enviado.tsx`) con «Abrir WhatsApp» y «Listo». La web no puede saber si la persona tocó enviar.

**Cómo se prueba** (parado en `pw`, con backend y sitio locales):
`MSYS_NO_PATHCONV=1 node acciones-contacto.mjs --salida "$EV"`

Cubre: el mensaje exacto con tildes, `&`, `#`, `%`, emojis y saltos; una sola apertura y un solo guardado; campos vacíos, correo incompleto y casilla sin marcar (no abre nada); servidor caído, 429 y 500 (no borra lo escrito); ventana bloqueada; mensaje muy largo; foco, Tab y Esc; saltos y desborde de 360 a 1920.

- `wa.me` se intercepta siempre: no sale ningún mensaje real.
- Guarda dos consultas inventadas por corrida (`prueba.contacto@ejemplo.com`). El servidor frena más de 5 cada 10 minutos por IP: con más de dos corridas seguidas, los pasos reales fallan por eso.
- Mirar además: `contacto-375-tarjeta.png` y `contacto-375-sin-guardar.png`.
- Sin cubrir: la aplicación de WhatsApp en un celular real.
