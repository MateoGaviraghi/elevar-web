import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/curso/ficha-parts";
import { FichaImprimible } from "@/components/curso/ficha-imprimible";
import { ApiError, getCourse } from "@/lib/api";
import type { Course } from "@/types";

// "Descargar información en PDF" (Mateo, 2026-10-19: los PDF van sí o sí). La ficha
// completa en una hoja para imprimir o guardar como PDF. Cuando el admin permita
// subir un PDF propio (`pdf_url`), el botón de la ficha lleva a ese archivo.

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
  return (
    <div className="bg-neutral-50 py-10 print:bg-transparent print:py-0">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="mx-auto mb-6 flex max-w-[820px] items-center justify-between px-4 print:hidden">
        <p className="text-sm text-neutral-700">Vista para imprimir o guardar como PDF.</p>
        <PrintButton />
      </div>

      <FichaImprimible course={course} />
    </div>
  );
}
