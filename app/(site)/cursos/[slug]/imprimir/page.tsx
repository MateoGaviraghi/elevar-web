import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonPdf } from "@/components/curso/boton-pdf";
import { FichaImprimible } from "@/components/curso/ficha-imprimible";
import { ApiError, getCourse } from "@/lib/api";
import { urlCorta } from "@/lib/ficha-curso";
import type { Course } from "@/types";

// La ficha del curso en pantalla. El botón «Descargar PDF» baja el archivo directo (2026-12-23); esta página queda
// de respaldo (sin JavaScript, o si el PDF no se pudo armar) y también se puede imprimir.

// Al imprimir solo queda la hoja: el header, el pie y los botones flotantes del sitio no salen.
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 14mm; }
  body * { visibility: hidden !important; }
  #ficha-pdf, #ficha-pdf * { visibility: visible !important; }
  #ficha-pdf { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; }
}`;

async function fetchCourse(slug: string): Promise<Course | null> {
  try {
    return await getCourse(slug);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const course = await fetchCourse(params.slug);
  return { title: course ? `${course.code} · ${course.title} — PDF` : "Curso no encontrado — Elevar", robots: { index: false } };
}

export default async function PrintCoursePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const course = await fetchCourse(params.slug);
  if (!course) notFound();
  // La dirección por la que entró la persona, para el link de inscripción.
  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <div className="bg-neutral-50 py-10 print:bg-transparent print:py-0">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="mx-auto mb-6 flex max-w-[820px] flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <Link href={`/cursos/${course.slug}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-neutral-700 transition-colors hover:text-ink-900">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          Volver al curso
        </Link>
        <BotonPdf course={course} enHoja className="inline-flex min-h-11 items-center bg-brand-600 px-5 text-sm font-semibold text-neutral-0 transition-colors hover:bg-brand-700" avisoClassName="basis-full text-ink-900">
          Descargar PDF
        </BotonPdf>
      </div>

      <FichaImprimible course={course} url={urlCorta(origen, course.code)} />
    </div>
  );
}
