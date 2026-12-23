# Ficha del curso en PDF (`/cursos/<slug>` → «Descargar PDF», y `/cursos/<slug>/imprimir`)

El PDF se arma en el navegador (`components/curso/ficha-pdf.tsx`) y la hoja en pantalla (`ficha-imprimible.tsx`, la misma de «Revisar» en el panel) sale de los mismos datos (`lib/ficha-curso.ts`). Diseño: las dos fichas modelo de Laura.

`node acciones-ficha.mjs --salida "$EV" --slug <slug> [--base …]` (el slug termina en el código): baja el PDF tocando el botón en 1440 y 375, nombre y hojas, «Preparando el PDF…», dos toques = una descarga, el aviso si no se puede armar, la hoja en pantalla, el link corto `/cursos/<código>`, que no haya cuentas ni DNI, y sin JavaScript.

Lo que hay que mirar en el PDF:

- Curso pago: 3 hojas numeradas (4 si el temario es muy largo; nunca una hoja con un solo renglón). Webinar: 1.
- Sin carga horaria (hoy todos los en vivo), la primera tarjeta es la fecha.
- Sin certificado: no aparece la palabra «certificado». Con medios propios sin Western Union: no va el 20 %.
- Nunca CBU, DNI, domicilio particular ni `{{CONFIRMAR}}`.
- Los textos de la cursada son los mismos en la ficha, la página del curso, `/terminos` y el comprobante (360 días; en vivo, enlace por mail y grabación 15 días).
