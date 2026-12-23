"use client";

/**
 * «Descargar PDF» de un curso (Mateo, 2026-12-23): baja el archivo directo. El PDF se arma en el navegador, y el
 * generador se carga recién al tocar. Es un link a la hoja en pantalla: sin JavaScript, o abriéndolo en otra
 * pestaña, se llega a la misma ficha. Si ELEVAR cargó un PDF propio en el panel, lleva a ese archivo.
 */
import { useState, type ReactNode } from "react";
import type { Course } from "@/types";
import { urlCorta } from "@/lib/ficha-curso";

type Estado = "listo" | "armando" | "error";

interface Props {
  course: Course;
  className: string;
  children: ReactNode;
  avisoClassName?: string;
  /** Dentro de la hoja en pantalla va como botón: un link a la misma página lo toma el scroll del sitio. */
  enHoja?: boolean;
}

export function BotonPdf({ course, className, children, avisoClassName = "", enHoja = false }: Props) {
  const [estado, setEstado] = useState<Estado>("listo");

  if (course.pdf_url) {
    return (
      <a href={course.pdf_url} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }

  const bajar = async () => {
    if (estado === "armando") return;
    setEstado("armando");
    try {
      const { descargarFicha } = await import("./ficha-pdf");
      await descargarFicha(course, urlCorta(window.location.origin, course.code));
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  };

  const hoja = `/cursos/${course.slug}/imprimir`;
  const texto = estado === "armando" ? "Preparando el PDF…" : children;
  return (
    <>
      {enHoja ? (
        <button type="button" onClick={bajar} aria-busy={estado === "armando"} className={className}>
          {texto}
        </button>
      ) : (
        <a
          href={hoja}
          rel="nofollow"
          aria-busy={estado === "armando"}
          className={className}
          onClick={(e) => {
            // Con Ctrl, Shift o la rueda, el navegador abre la hoja en otra pestaña.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            void bajar();
          }}
        >
          {texto}
        </a>
      )}
      {estado === "error" && (
        <p role="alert" className={`text-sm ${avisoClassName}`}>
          No pudimos armar el PDF.{" "}
          {enHoja ? "Probá de nuevo." : <a href={hoja} className="whitespace-nowrap font-semibold underline underline-offset-4">Ver la ficha en pantalla</a>}
        </p>
      )}
    </>
  );
}
