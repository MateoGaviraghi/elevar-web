import { pegarTodo } from "@/lib/texto";
/** Bloque de contenido del cuerpo de una nota. */
export interface BlogBlock {
  type: "p" | "h" | "li";
  text: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  /** Gancho corto que va sobre la imagen (overlay), tal como el sitio real. */
  hook: string;
  /** Bajada que acompaña al título. */
  teaser: string;
  category: string;
  /** Día de la nota, AAAA-MM-DD. */
  date: string;
}

// ── Notas desde el backend (revisión 2.0, tanda 4 del panel, D-022) ──────────────────────────
// Desde el 2026-12-21 las notas viven en la base y las carga el panel; en el código no queda ninguna.

/** Una nota con su texto, como la usa el sitio. */
export interface NotaBlog extends BlogPost {
  bloques: BlogBlock[];
  /** Nombre de la foto de la galería: `public/assets/blog/fotos/<foto>.webp`. */
  foto: string;
  /** Va arriba de todo en /blog en lugar de la más nueva. */
  fijada: boolean;
}

/** La nota cambia poco: se vuelve a pedir cada 5 minutos, como los cursos. */
const BLOG_TTL = 300;
const API = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** El texto con marcas del panel, en bloques: «## » subtítulo, «- » viñeta, el resto párrafo. Un renglón por bloque. */
export function bloquesDe(texto: string): BlogBlock[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l): BlogBlock => (l.startsWith("## ") ? { type: "h", text: l.slice(3).trim() } : l.startsWith("- ") ? { type: "li", text: l.slice(2).trim() } : { type: "p", text: l }));
}

interface NotaApi { slug: string; title: string; hook: string; teaser: string; category: string; date: string; foto: string; body: string; is_pinned: boolean }

/** Las notas publicadas, de la más nueva a la más vieja. Sin `NEXT_PUBLIC_API_URL`, ninguna. */
export async function getNotas(): Promise<NotaBlog[]> {
  if (!API) return [];
  let res: Response;
  try {
    res = await fetch(`${API}/api/v1/blog/`, { next: { revalidate: BLOG_TTL } });
  } catch {
    throw new Error("No pudimos cargar el blog.");
  }
  if (!res.ok) throw new Error(`No pudimos cargar el blog (${res.status}).`);
  const notas = (await res.json()) as NotaApi[];
  return notas.map((n) => pegarTodo({
    slug: n.slug, title: n.title, hook: n.hook, teaser: n.teaser, category: n.category, date: n.date,
    foto: n.foto, fijada: n.is_pinned, bloques: bloquesDe(n.body),
  }));
}
