// Datos de la lista del blog (/blog): fecha, minutos de lectura y foto de cada cápsula.
// Desde el 2026-12-21 (D-022) las notas vienen del backend (`getNotas` en `lib/blog.ts`).
import { getNotas, type NotaBlog } from "@/lib/blog";
import { formatBlogDate } from "@/lib/blog-date";

export interface Capsula extends NotaBlog {
  href: string;
  /** La fecha para leer («28 de mayo de 2026»). La de la base queda en `date`. */
  fecha: string;
  minutos: number;
  /** Ruta de la foto de la galería (licencia Unsplash, sin caras), en `public/assets/blog/fotos/`. */
  foto: string;
}

/** Minutos de lectura según el largo real de la nota (200 palabras por minuto). */
function minutos(n: NotaBlog): number {
  const palabras = n.bloques.map((b) => b.text).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palabras / 200));
}

/** Todas las cápsulas publicadas, de la más nueva a la más vieja. */
export async function getCapsulas(): Promise<Capsula[]> {
  const notas = await getNotas();
  return [...notas]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((n) => ({
      ...n,
      href: `/blog/${n.slug}`,
      fecha: formatBlogDate(n.date),
      minutos: minutos(n),
      foto: `/assets/blog/fotos/${n.foto}.webp`,
    }));
}
