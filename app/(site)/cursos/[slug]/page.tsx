import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { RelatedCourses } from "@/components/catalog/related-courses";
import { CourseFicha } from "@/components/curso/ficha";
import { plantillaDe } from "@/lib/formacion-templates";
import { ApiError, finalizado, getCourse, getCourses } from "@/lib/api";
import type { Course } from "@/types";

// Fase 0 (mockup sobre next dev): se renderiza on-demand. En Fase 1 (export estático)
// añadir generateStaticParams() con los slugs publicados.

// Va acá y no en ficha-parts ("use client"): un objeto importado de un módulo de
// cliente llega al servidor como referencia, no como valor.
const MODALITY_PATH: Record<Course["modality"], { slug: string; label: string }> = {
  ASYNC: { slug: "cursos-asincronicos", label: "Curso asincrónico" },
  LIVE: { slug: "cursos-online-en-vivo", label: "Curso online en vivo" },
  WEBINAR: { slug: "webinars-gratuitos", label: "Webinar gratuito" },
  EBOOK: { slug: "e-books", label: "E-Book" },
};

async function fetchCourse(slug: string): Promise<Course | null> {
  try {
    return await getCourse(slug);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Dirección vieja de un curso cuyo título cambió: el slug termina en el código
 * ("…-ca41"), que no cambia. También el link corto de la ficha en PDF («/cursos/ca41»), aunque el curso ya se
 * haya dado: su página lleva a la lista de su modalidad. Devuelve el slug actual o null. */
async function currentSlugFor(slug: string): Promise<string | null> {
  const code = slug.split("-").pop()?.toLowerCase();
  if (!code) return null;
  const { results } = await getCourses({ finalizados: true });
  return results.find((c) => c.slug.endsWith(`-${code}`))?.slug ?? null;
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const course = await fetchCourse(params.slug);
  if (!course) return { title: "Curso no encontrado — Elevar" };
  return {
    title: `${course.code} · ${course.title} — Elevar Formación`,
    description: course.objectives ?? course.summary,
  };
}

export default async function CourseDetailPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const course = await fetchCourse(params.slug);
  if (!course) {
    const current = await currentSlugFor(params.slug);
    if (current && current !== params.slug) permanentRedirect(`/cursos/${current}`);
    notFound();
  }
  // Ya realizado (sin fecha por venir): no se muestra; lleva a la lista de su modalidad.
  // Temporal (307): si se le carga una fecha nueva, la ficha vuelve sola.
  if (finalizado(course)) redirect(`/formacion/${MODALITY_PATH[course.modality].slug}`);

  const data = {
    course,
    tpl: plantillaDe(course),
    modality: MODALITY_PATH[course.modality],
  };

  return (
    <>
      <CourseFicha data={data} />
      <RelatedCourses courseId={course.id} modality={course.modality} categorySlug={course.category?.slug} />
    </>
  );
}
