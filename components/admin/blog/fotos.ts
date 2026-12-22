/**
 * La galería de fotos para las notas del blog (D-022): las de `public/assets/blog/fotos/` (Unsplash, sin caras).
 * Producción no guarda archivos subidos, así que la foto se elige de acá. Para sumar una: dejar el `.webp` en esa
 * carpeta y su nombre en esta lista (una publicación del sitio).
 */
export const FOTOS_BLOG = [
  "componentes-incertidumbre-microbiologia-iso-19036",
  "fuentes-de-deteccion-de-no-conformidades",
  "relacion-entre-veracidad-precision-y-exactitud",
  "auditorias-internas-y-cultura-de-calidad",
  "informacion-documentada-que-mantener-y-conservar",
  "priorizacion-de-tareas-en-el-laboratorio",
  "rotulado-de-reactivos-en-el-laboratorio-de-quimica",
  "correlacion-de-resultados-numeral-7-7-1-iso-17025",
  "no-conformidad-en-mas-de-un-requisito",
] as const;

export const rutaFoto = (foto: string) => `/assets/blog/fotos/${foto}.webp`;
