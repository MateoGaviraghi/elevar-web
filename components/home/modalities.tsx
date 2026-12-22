import type { Course } from "@/types";
import { getCourses } from "@/lib/api";
import { MODALITIES } from "@/lib/formacion-modalities";
import { formatARS } from "@/lib/formatters";
import { Mosaico, type Forma } from "@/components/home/formas/mosaico";
import { pegarTodo } from "@/lib/texto";

/* "Cuatro formas de capacitarte" (inicio): datos de la sección. Textos de lib/formacion-modalities.ts
 * (los mismos de Formación) y cursos reales. El diseño está en components/home/formas/mosaico.tsx. */

const TZ = "America/Argentina/Buenos_Aires";
const dated = (c: Course) => c.modality === "LIVE" || c.modality === "WEBINAR";
const startsAt = (c: Course) => (c.sessions[0] ? new Date(c.sessions[0].starts_at).getTime() : 0);
const upcoming = (c: Course) => !!c.sessions[0] && c.sessions[0].status !== "FINISHED";

/** Tres cursos: los próximos por fecha en las modalidades con fecha; si no, los primeros. */
function picksOf(list: Course[]): Course[] {
  if (list.some(dated)) return list.filter(upcoming).sort((a, b) => startsAt(a) - startsAt(b)).slice(0, 3);
  return list.slice(0, 3);
}

function metaOf(c: Course): string {
  if (dated(c) && c.sessions[0]) {
    const d = new Date(c.sessions[0].starts_at);
    const day = d.toLocaleDateString("es-AR", { timeZone: TZ, day: "numeric" });
    const month = d.toLocaleDateString("es-AR", { timeZone: TZ, month: "short" }).replace(".", "").toUpperCase();
    return `${day} ${month}`;
  }
  return parseFloat(c.price) === 0 ? "Gratis" : formatARS(c.price);
}

const EMPTY_NOTE: Record<string, string> = pegarTodo({
  EBOOK: "Estamos preparando los primeros e-books.",
});

/** Fotos provisorias (las definitivas, de Laura o de banco con OK de Mateo). Cada una tiene su versión teñida. */
const FOTO: Record<string, { foto: string; foco: string }> = {
  LIVE: { foto: "en-vivo", foco: "78% 60%" },
  ASYNC: { foto: "asincronicos", foco: "30% 45%" },
  WEBINAR: { foto: "webinars", foco: "42% 50%" },
  EBOOK: { foto: "e-books", foco: "48% 70%" },
};

export async function ModalitiesSection() {
  // Sin catch: si la API falla, falla el build (Vercel deja el despliegue anterior) o la
  // revalidación (Next deja la última página buena). Nunca se publica una lista vacía.
  const { results: courses } = await getCourses();
  const items: Forma[] = MODALITIES.map((m) => {
    const list = courses.filter((c) => c.modality === m.modality);
    return {
      slug: m.slug,
      title: m.title,
      short: m.short,
      desc: m.desc,
      count: list.length,
      picks: picksOf(list).map((c) => ({ code: c.code, title: c.title, slug: c.slug, meta: metaOf(c) })),
      note: EMPTY_NOTE[m.modality] ?? null,
      ...FOTO[m.modality],
    };
  });

  return <Mosaico items={items} />;
}
