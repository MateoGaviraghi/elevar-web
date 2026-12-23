# Órdenes (`/admin/ordenes`)

Rediseñada el 2026-11-25 con la forma del portal CESS, igual que Consultas (D-004). Banda azul con cuatro cifras que filtran y lo cobrado en el mes por moneda; barra de filtros; tabla en su tarjeta con la paginación abajo; tocar una fila abre la tarjeta de la orden al centro (`?ver=<public_id>`). Sale de `GET /api/v1/panel/ordenes/`, `GET /api/v1/panel/ordenes/cifras/` y `GET /api/v1/panel/ordenes/<public_id>/`. El menú lateral cuenta con `GET /api/v1/panel/contadores/`.

## Qué comprobar

- **Recorrido:** `--rutas "/admin/ordenes,/admin/ordenes?estado=TODAS,/admin/ordenes?estado=DEVUELTAS&ver=<public_id>"` a los cinco anchos, con 0 saltos, 0 desborde y consola limpia.
- **Entra en pantalla:** la lista y la tarjeta abierta entran sin scrollear a 1366×650, 1440×900 y 1920×1080.
- **Cifras:** «Falta dar acceso» = `estado=PAID` sin devolver, con «N atrasadas» en naranja (el plazo, abajo, D-027); «Sin completar» = `estado=SIN_COMPLETAR` (la misma regla del Inicio: fallidas, canceladas o pendientes de más de 1 h en 30 días, sin las de quien después pagó); «Cumplidas» = `estado=FULFILLED` sin devolver; «Devueltas» = `refunded_at` puesto. «Cobrado en <mes>»: una cifra por moneda, sin las devueltas. Nunca se suman pesos con dólares.
- **Orden de la lista:** en «Falta dar acceso», primero la que vence antes (D-027); en el resto, de la más nueva a la más vieja.
- **Filtros:** Estado, Medio (Mercado Pago, Stripe), Curso (lista con scroll), Fecha. El buscador busca nombre, empresa o el número corto (`#F66DC23D`, con o sin `#`); el correo no viaja en la dirección.
- **Dar acceso:** el botón de la fila abre la tarjeta con «Dar acceso al aula» a mano (`?accion=acceso`). «Ya le di el acceso» pide confirmar; «Volver» no marca nada; «Sí, ya tiene el acceso» la pasa a cumplida (`orden.cumplida` en la auditoría), la tarjeta muestra «Acceso dado», la fila sale del filtro, aparece el aviso y el número del menú baja sin cambiar de pantalla. No hay «Deshacer»: no se deshace desde el panel. Eso es lo de un asincrónico o un e-book: en un curso en vivo cambia (abajo, D-026).
- **Tarjeta:** cursos con fecha, lugares y **participantes con su correo**; correo del comprador con «Copiar»; teléfono, empresa y DNI tapado (`**.***.456`) con «Mostrar» (deja `orden.ver_dni` y avisa «Queda registrado que viste el DNI»); pago con el id de Mercado Pago o de Stripe; «Escribirle» abre el correo propio (`mailto:` con asunto) o WhatsApp (no se envía desde el panel); notas internas (en la auditoría queda solo el largo); historial. ↑ ↓ recorren, Esc cierra. La dirección vieja `/admin/ordenes/<public_id>` lleva a la lista de todas con la tarjeta abierta.
- **Devuelta:** chip rojo «Devuelta», total tachado y el aviso arriba de la tarjeta («No le des el acceso», o, si ya estaba cumplida, «revisá si hay que darlo de baja en el aula»). El estado de la orden no cambia.
- **Celular:** cifras de a dos, menús de a dos; cada fila es una tarjeta: nombre y curso, estado con el total, y abajo número, medio y hace cuánto.

## Devoluciones (backend)

- Mercado Pago: un aviso de pago con estado `refunded` o `charged_back`, del mismo pago que pagó la orden, la marca devuelta (`refunded_at`), libera los lugares y deja `orden.devuelta`. Una devolución parcial deja el pago «approved» y no se marca.
- Stripe: el evento `charge.refunded`; se consulta el cobro a Stripe y solo una devolución total marca la orden. **Hay que sumar `charge.refunded` al destino del aviso en el panel de Stripe.**
- Pruebas: `backend/tests/test_devoluciones.py` (proveedores simulados, firmas reales). En local no se prueban avisos reales.

## Selectores

- Tabla: `table[aria-label=Órdenes]`, filas `tr[data-fila=<public_id>]`, acciones `[data-accion]` («Dar acceso a …», «Escribirle a …»).
- Tarjeta: `div[role=dialog]`; confirmación `[role=alertdialog]`; aviso `[role=status]`.
- Script de la sesión que lo armó: `ordenes-flujo.mjs` (entra en pantalla, dar acceso, teclado, DNI, devueltas, búsqueda por número, celular); vive en el scratchpad.

## Recordatorio y otras compras (D-023)

- **Datos:** `pruebas/panel/sembrar_recordatorio.py` (solo `elevar_e2e`, correos `recordar.*@ejemplo.com`, `SALIDA=<recordar.json>`). **Flujo:** `pruebas/panel/recordatorio-flujo.mjs <visor.json> <salida> <recordar.json>` copiado a la carpeta `pw`; manda el mail por la consola del backend, así que se siembra de nuevo antes de cada corrida.
- **Qué mirar:** sin completar de más de 72 h: botón, confirmación con el correo y «Volver» que no manda; de menos: «Se puede mandar desde el…»; ya mandado: «Ya le mandamos uno…», sin botón, también en otra compra de la misma persona. Una cumplida no muestra el bloque.
- **La orden pública:** pendiente de más de 72 h dice «falta el pago» y «Pagar con Mercado Pago» abre la compra con el curso; una de hace 2 h sigue diciendo «¡Gracias!».

## Según lo comprado (D-026)

- **Datos:** `pruebas/panel/sembrar_en_vivo.py` (solo `elevar_e2e`, correos `envivo.*@ejemplo.com`, `SALIDA=<envivo.json>`); se siembra de nuevo antes de cada corrida. **Flujo:** `pruebas/panel/orden-en-vivo.mjs` y, para los botones, `orden-en-vivo-botones.mjs`, los dos con `<visor.json> <salida> <envivo.json>` y copiados a la carpeta `pw`.
- **Qué mirar:** solo en vivo: «Mandar el enlace», «Ya le mandé el enlace», sin nombrar el aula, y «Dentro de las 48 horas de terminado…» (sin certificado, solo la grabación); de los dos: «Dar acceso y mandar el enlace», tres pasos, «Ya hice los dos». Al marcar cambian también «Enlace mandado» y el historial. Una en vivo devuelta dice «No le mandes el enlace». Ni el Inicio ni la lista de Órdenes nombran el aula.

## El plazo de una compra en vivo (D-027)

- **Datos:** `pruebas/panel/sembrar_plazo.py` (solo `elevar_e2e`, correos `plazo.*@ejemplo.com`, `SALIDA=<plazo.json>`; usa el curso CV98 de `sembrar_en_vivo.py`). **Flujo:** `pruebas/panel/plazo-en-vivo.mjs <visor.json> <salida> <plazo.json>`: Órdenes y el Inicio.
- **Qué mirar:** una compra toda en vivo dice «Empieza el…» (o «Empezó el…»): en gris si no apura, en rojo si está atrasada. Las demás siguen con «Pagó hace…».
