/**
 * Encuentros de una fecha en vivo (D-013, 2026-11-30). Una edición se puede dictar en varios días y se compra entera:
 * la fecha va del primer encuentro al último. Sin `meetings` (o con uno solo) es un día común, como antes.
 */
import { formatDate } from "@/lib/formatters";
import { pegar } from "@/lib/texto";
import type { Meeting } from "@/types";

const ZONA = "America/Argentina/Buenos_Aires";

interface ConEncuentros {
  starts_at: string;
  ends_at: string;
  meetings?: Meeting[] | null;
}

/** Los encuentros de una fecha: los guardados si son dos o más; si no, la fecha misma como único encuentro. */
export function encuentrosDe(s: ConEncuentros): Meeting[] {
  return s.meetings && s.meetings.length > 1 ? s.meetings : [{ starts_at: s.starts_at, ends_at: s.ends_at }];
}

export const variosEncuentros = (s: ConEncuentros) => !!s.meetings && s.meetings.length > 1;

const partes = (iso: string) => {
  const f = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, day: "numeric", month: "long", year: "numeric" })
    .formatToParts(new Date(iso));
  const v = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return { dia: v("day"), mes: v("month"), anio: v("year") };
};

/** «del 2 al 16 de diciembre de 2026», «del 28 de noviembre al 5 de diciembre de 2026». En minúscula. */
export function periodo(s: ConEncuentros): string {
  const a = partes(s.starts_at);
  const b = partes(s.ends_at);
  if (a.anio !== b.anio) return `del ${a.dia} de ${a.mes} de ${a.anio} al ${b.dia} de ${b.mes} de ${b.anio}`;
  if (a.mes !== b.mes) return `del ${a.dia} de ${a.mes} al ${b.dia} de ${b.mes} de ${b.anio}`;
  return `del ${a.dia} al ${b.dia} de ${b.mes} de ${b.anio}`;
}

/** «Martes 2 de diciembre». */
export function diaLargo(iso: string): string {
  const t = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  return t.charAt(0).toUpperCase() + t.slice(1).replace(",", "");
}

export const horaDe = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/** La etiqueta de una fecha en el carrito y la orden: el día y la hora, o el período y cuántos encuentros. */
export function etiquetaDeFecha(s: ConEncuentros): string {
  if (!variosEncuentros(s)) return formatDate(s.starts_at);
  const t = periodo(s);
  return `${t.charAt(0).toUpperCase()}${t.slice(1)} · ${s.meetings!.length} encuentros`;
}

/**
 * La etiqueta de una fecha lista para mostrar: pegar() y «· 4 encuentros» unido a lo anterior, así nunca queda
 * «· 2 / encuentros» ni «de / 2026». Solo para pantalla: el dato guardado (carrito, orden) sigue con espacios comunes.
 */
export const fechaEnPantalla = (etiqueta: string) =>
  pegar(etiqueta).replace(/\s·\s(\d+)\s(encuentros)$/u, " · $1 $2");
