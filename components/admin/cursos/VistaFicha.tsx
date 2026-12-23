"use client";

import { useEffect, useRef, useState } from "react";
import { BotonFicha, Rotulo } from "@/components/admin/lista/Botones";
import { FichaImprimible, type DatosFicha } from "@/components/curso/ficha-imprimible";
import { urlCorta } from "@/lib/ficha-curso";
import { pegar } from "@/lib/texto";

/** Alto de la vista cerrada: deja ver el encabezado, los datos y el comienzo de los textos. */
const ALTO_CERRADA = 420;

/**
 * La ficha del curso en el paso «Revisar» (D-021, revisión 2.0, tanda 3): la misma hoja que el sitio ofrece para
 * imprimir (`components/curso/ficha-imprimible.tsx`), armada con lo que está escrito en el formulario, aunque no
 * esté guardado. Cerrada muestra el comienzo; «Ver la ficha entera» la abre en el lugar, sin otra ventana.
 * Lleva la letra del sitio (`letra-elevar`): con la del panel, el lema de la franja no entraba (D-025).
 * «Descargar PDF» arma el mismo archivo que baja quien visita el curso, con lo escrito. Se carga recién al tocar.
 * Con un link al PDF cargado, el sitio ofrece ese archivo en lugar de la ficha: se muestra el link.
 */
export function VistaFicha({ datos, pdfUrl }: { datos: DatosFicha; pdfUrl: string }) {
  const [entera, setEntera] = useState(false);
  const [larga, setLarga] = useState(false);
  const [pdf, setPdf] = useState<"listo" | "armando" | "error">("listo");
  const hoja = useRef<HTMLDivElement>(null);

  // Si la hoja entra entera en la vista cerrada, no hace falta el botón.
  useEffect(() => {
    const el = hoja.current;
    if (!el) return;
    const medir = () => setLarga(el.scrollHeight > ALTO_CERRADA + 8);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdfUrl]);

  const bajar = async () => {
    setPdf("armando");
    try {
      const { descargarFicha } = await import("@/components/curso/ficha-pdf");
      await descargarFicha(datos, urlCorta(window.location.origin, datos.code));
      setPdf("listo");
    } catch {
      setPdf("error");
    }
  };

  const link = pdfUrl.trim();
  return (
    <section aria-label="Ficha del curso" className="flex min-w-0 flex-col gap-3 rounded-[16px] border border-ink-100 p-4">
      <div className="flex flex-col gap-1">
        <Rotulo>Ficha del curso</Rotulo>
        <p className="text-sm text-neutral-700">
          {pegar(link ? "El sitio ofrece el PDF cargado en lugar de la ficha para imprimir." : "Así sale la ficha del sitio, en pantalla y en PDF, con lo que está escrito ahora.")}
        </p>
      </div>
      {link ? (
        <span><BotonFicha href={link} externo variante="contorno" icono="abrir">Abrir el PDF</BotonFicha></span>
      ) : (
        <>
          <div id="vista-ficha" className="letra-elevar relative overflow-hidden rounded-[12px] bg-neutral-50 ring-1 ring-ink-100"
            style={entera || !larga ? undefined : { maxHeight: ALTO_CERRADA }}>
            <div ref={hoja}>
              <FichaImprimible course={datos} id="ficha-vista" className="!max-w-none !border-0 !shadow-none" />
            </div>
            {larga && !entera && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-neutral-0 to-neutral-0/0" />}
          </div>
          <div className="flex flex-wrap gap-2">
            {larga && (
              <button type="button" onClick={() => setEntera((x) => !x)} aria-controls="vista-ficha" aria-expanded={entera}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-ink-200 bg-neutral-0 px-4 font-sub text-sm font-semibold text-ink-900 outline-none transition-[transform,border-color] duration-150 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 active:scale-[0.97] [@media(hover:hover)]:hover:border-ink-900">
                {entera ? "Ver solo el comienzo" : "Ver la ficha entera"}
              </button>
            )}
            <BotonFicha variante="contorno" onClick={() => void bajar()} deshabilitado={pdf === "armando"} icono="descargar">{pdf === "armando" ? "Preparando el PDF…" : "Descargar PDF"}</BotonFicha>
          </div>
          {pdf === "error" && <p role="alert" className="text-sm text-status-error">No pudimos armar el PDF. Probá de nuevo.</p>}
        </>
      )}
    </section>
  );
}
