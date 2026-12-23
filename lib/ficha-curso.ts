/**
 * Datos de la ficha del curso (revisión 2.0, tanda 6; Mateo, 2026-12-23), con el formato de las dos fichas modelo
 * de Laura (asincrónico y sincrónico). Se arman una sola vez y los usan las dos salidas: la hoja en pantalla
 * (`components/curso/ficha-imprimible.tsx`: la página `/cursos/<slug>/imprimir` y «Revisar» del panel) y el PDF que
 * se descarga (`components/curso/ficha-pdf.tsx`).
 *
 * El PDF es público: nunca lleva CBU, DNI ni domicilio particular (Mateo: «2 sí»). Los medios que se pagan con esos
 * datos dicen a dónde pedirlos.
 */
import type { Course } from "@/types";
import { CONTACT } from "@/lib/contact";
import { diaLargo, encuentrosDe, horaDe, periodo, variosEncuentros } from "@/lib/encuentros";
import { formatARS } from "@/lib/formatters";
import { partirPaso, plantillaDe, sinCertificado } from "@/lib/formacion-templates";
import { pegar, sinDuros, sinViuda } from "@/lib/texto";

/** Lo que la ficha lee del curso. El panel lo arma con lo que hay escrito en el formulario. */
export type DatosFicha = Pick<
  Course,
  "code" | "code_suffix" | "title" | "modality" | "price" | "price_usd" | "duration_hours" | "instructor"
  | "objectives" | "syllabus" | "includes" | "certificate" | "payment" | "sessions"
> & { lead?: string | null };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ── Temario y objetivos (los usan también las piezas de la página del curso) ──

/** Siglas que quedan en mayúscula cuando un tema viene todo en mayúscula. */
export const SIGLAS = new Set(["ISO", "IEC", "IRAM", "OAA", "ILAC", "ELEVAR", "ANMAT", "SENASA", "BPL", "BPM", "GMP", "HACCP", "SGC"]);

/** Si el texto viene todo en mayúscula, en minúscula salvo las siglas y lo que lleva números. */
const oracion = (t: string) =>
  t !== t.toUpperCase()
    ? t
    : cap(
        t
          .split(" ")
          .map((w) => (SIGLAS.has(w.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, "")) || /[\d/]/.test(w) ? w : w.toLowerCase()))
          .join(" "),
      );

/** Título de bloque: "PRIMERA PARTE – GESTIÓN DE EQUIPOS" (agrupa módulos; puede traer su detalle tras «:»). */
export interface SyllabusBlock {
  label: string;
  detail: string;
}

/** Temario: líneas sueltas, módulos ("MÓDULO 1 | …") o títulos de bloque, en minúscula de oración. */
export function syllabusOf(c: Pick<Course, "syllabus">): { title: string; isModule: boolean; block?: SyllabusBlock }[] {
  return (c.syllabus ?? []).map((line) => {
    const b = line.match(/^(\S+\s+PARTE)\s*[–\-:]\s*(.+)$/i);
    if (b) {
      const [name, ...rest] = b[2].split(":");
      return {
        title: oracion(name.trim()),
        isModule: false,
        block: {
          label: cap(b[1].toLowerCase()),
          // Separadores pegados a la palabra anterior: ningún renglón empieza con un guion.
          detail: rest.join(":").trim().replace(/\s+([-–])\s+/g, (_, d: string) => `\u00a0${d === "-" ? "·" : "–"} `),
        },
      };
    }
    const m = line.match(/^M[ÓO]DULO\s*\d+\s*[|.:\-–]\s*(.+)$/i);
    if (!m) return { title: line, isModule: false };
    return { title: oracion(m[1].trim()), isModule: true };
  });
}

export function objectivesOf(c: Pick<Course, "objectives">): string[] {
  return (c.objectives ?? "").split("\n").map((s) => s.trim().replace(/\.$/, "")).filter(Boolean);
}

// ── Íconos (trazos en una caja de 24, para dibujarlos igual en la página y en el PDF) ──

export const ICONOS = {
  reloj: ["M12 5a8 8 0 1 0 0 16 8 8 0 1 0 0-16Z", "M12 9v4l2.5 1.5", "M9.5 2.5h5"],
  fecha: ["M4 5h16v16H4Z", "M4 10h16M8 3v4M16 3v4"],
  pantalla: ["M3 4h18v12H3Z", "M8 20h8M12 16v4"],
  persona: ["M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z", "M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"],
  documento: ["M6 3h9l4 4v14H6Z", "M15 3v4h4", "M9 13h6M9 17h4"],
  video: ["M3 4h18v13H3Z", "M10 8v5l4.5-2.5Z", "M8 21h8"],
  ejercicio: ["M5 4h14v11H5Z", "M9 9.5l2 2 4-4", "M3 19h18"],
  consulta: ["M4 4h16v12H11l-4 4v-4H4Z", "M8 9h8M8 12h5"],
  tilde: ["M20 6 9 17l-5-5"],
  aviso: ["M12 4 2.5 20h19Z", "M12 10v4.5M12 17v.4"],
  lugar: ["M12 21s7-6.4 7-11.5a7 7 0 0 0-14 0C5 14.6 12 21 12 21Z", "M12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5Z"],
  telefono: ["M6 3h3.5l2 5-2.5 1.5a12 12 0 0 0 5.5 5.5L16 12.5l5 2V18a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z"],
  correo: ["M3 5h18v14H3Z", "m3 6.5 9 7 9-7"],
  web: ["M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z", "M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"],
} as const;

export type IconoFicha = keyof typeof ICONOS;

/** El dibujo de cada punto de «El curso incluye»: el curso puede tener los suyos (D-014). */
function iconoDe(punto: string): IconoFicha {
  const t = sinDuros(punto).toLowerCase();
  if (/video|grabaci|grabad/.test(t)) return "video";
  if (/consulta|whatsapp|mail/.test(t)) return "consulta";
  if (/ejercicio|evaluaci|examen/.test(t)) return "ejercicio";
  if (/pdf|presentaci|material|documento/.test(t)) return "documento";
  return "tilde";
}

// ── La ficha ──

export interface TarjetaFicha {
  icono: IconoFicha;
  etiqueta: string;
  valor: string;
  detalle: string[];
}

export interface FichaCurso {
  codigo: string;
  tipo: string;
  titulo: string;
  bajada: string | null;
  tarjetas: TarjetaFicha[];
  encuentros: string[];
  objetivos: string[];
  /** `bloque` = título que agrupa («Primera parte»); los temas llevan su número. */
  temario: { numero: number | null; titulo: string; rotulo: string | null; detalle: string | null }[];
  /** Un e-book no se cursa: cambian los títulos de esa parte. */
  ebook: boolean;
  incluye: { icono: IconoFicha; texto: string }[];
  cursada: { rotulo: string | null; texto: string }[];
  certificado: { intro: string; tipos: { nombre: string; regla: string }[] } | null;
  gratis: boolean;
  costos: { etiqueta: string; valor: string; detalle: string }[];
  /** «Precios al 23 de diciembre de 2026»: el PDF se guarda y se presenta días después. */
  fechaPrecios: string | null;
  pagos: { region: string; opciones: { medio: string; detalle: string | null }[] }[];
  recordatorio: string | null;
  beneficios: { etiqueta: string; valor: string; detalle: string }[];
  /** Página del curso, para inscribirse; corta («/cursos/ca55» lleva a la página completa). null en el panel: el curso puede no estar publicado. */
  url: string | null;
  contacto: { icono: IconoFicha; texto: string; href: string | null }[];
  archivo: string;
}

const TIPO: Record<Course["modality"], string> = {
  ASYNC: "Curso asincrónico",
  LIVE: "Curso sincrónico",
  WEBINAR: "Webinar gratuito",
  EBOOK: "E-Book",
};

const HORA_OFICIAL = "Hora oficial de Argentina, UTC−3";
const ZONA = "America/Argentina/Buenos_Aires";
const fechaLarga = (d: Date | string) =>
  new Date(d).toLocaleDateString("es-AR", { timeZone: ZONA, day: "numeric", month: "long", year: "numeric" });

/** «ISO 7218» no se parte entre la sigla y el número. */
const norma = (t: string) => t.replace(/\b(ISO(?:\/IEC)?|IRAM|OAA|DEC)\s+(?=\d)/g, "$1\u00A0");

/** Un punto o un tema: además, la última palabra no baja sola. */
const punto = (t: string) => norma(t).replace(/\s+(\S+)$/u, "\u00A0$1");

/** Lo que falta confirmar con ELEVAR no sale en un documento que se descarga. */
const listo = (t: string) => !t.includes("{{");

const manual = (medio: string) => /transferencia|western|giro/i.test(medio);

function detalleDelMedio(medio: string, url: string | null): string | null {
  const t = sinDuros(medio);
  if (/mercado\s*pago/i.test(t)) return `tarjeta de crédito o débito, efectivo o dinero en cuenta, ${url ? "desde la página del curso" : "desde la web"}`;
  if (/stripe|tarjeta/i.test(t)) return url ? "desde la página del curso" : "desde la web";
  if (manual(t)) return `pedí los datos a ${CONTACT.email}`;
  return null;
}

function tarjetasDe(c: DatosFicha): TarjetaFicha[] {
  const s = c.sessions[0];
  const varios = !!s && variosEncuentros(s);
  const cuando = s ? (varios ? cap(periodo(s)) : fechaLarga(s.starts_at)) : null;
  const horario = s ? (varios ? `${s.meetings!.length}\u00A0encuentros` : `De ${horaDe(s.starts_at)} a ${horaDe(s.ends_at)}\u00A0h`) : null;
  const vivo = c.modality === "LIVE" || c.modality === "WEBINAR";
  const t: TarjetaFicha[] = [];

  if (c.duration_hours) {
    const horas = `${c.duration_hours}\u00A0${c.duration_hours === 1 ? "hora" : "horas"}`;
    t.push({ icono: "reloj", etiqueta: "Carga horaria", valor: sinCertificado(c) ? horas : `${horas} ${c.duration_hours === 1 ? "certificada" : "certificadas"}`, detalle: [] });
  } else if (cuando) {
    // Los cursos en vivo no tienen cargada la carga horaria: en su lugar va la fecha.
    t.push({ icono: "fecha", etiqueta: varios ? "Fechas" : "Fecha y hora", valor: cuando, detalle: [horario!, HORA_OFICIAL] });
  }

  if (vivo) {
    t.push({
      icono: "pantalla", etiqueta: "Modalidad", valor: "Sincrónica",
      detalle: ["Online, en vivo.", ...(c.duration_hours && cuando ? [cuando, horario!, HORA_OFICIAL] : [])],
    });
  } else if (c.modality === "EBOOK") t.push({ icono: "documento", etiqueta: "Formato", valor: "E-Book", detalle: [] });
  else t.push({ icono: "pantalla", etiqueta: "Modalidad", valor: "Asincrónica", detalle: ["Desde la plataforma de capacitación\u00A0ELEVAR."] });

  if (c.instructor && c.modality !== "EBOOK") {
    t.push({ icono: "persona", etiqueta: "Disertante", valor: c.instructor.name, detalle: c.instructor.role ? [c.instructor.role] : [] });
  }
  return t.map((x) => ({ ...x, valor: pegar(x.valor), detalle: x.detalle.map((d) => norma(pegar(d))) }));
}

/** Dirección corta del curso: la página completa tiene hasta 150 letras y no entra en un renglón impreso. */
export const urlCorta = (origen: string, codigo: string) => `${origen}/cursos/${codigo.toLowerCase()}`;

export function armarFicha(c: DatosFicha, { url = null, hoy = new Date() }: { url?: string | null; hoy?: Date } = {}): FichaCurso {
  const tpl = plantillaDe(c);
  const gratis = parseFloat(c.price) === 0;
  const s = c.sessions[0];
  let n = 0;

  const pagos = gratis
    ? []
    : tpl.payment.map((g) => ({
        region: /argentina/i.test(g.region) ? "Residentes en Argentina" : g.region,
        opciones: g.methods.map((m) => {
          const d = detalleDelMedio(m, url);
          return { medio: m, detalle: d && pegar(d) };
        }),
      }));
  const manuales = [...new Set(pagos.flatMap((g) => g.opciones.map((o) => sinDuros(o.medio))).filter(manual))]
    .map((m) => (/western/i.test(m) ? m : m.toLowerCase()));

  return {
    codigo: c.code,
    tipo: TIPO[c.modality] ?? "",
    titulo: norma(sinViuda(c.title)),
    bajada: c.lead ? pegar(c.lead) : null,
    tarjetas: tarjetasDe(c),
    encuentros: s && variosEncuentros(s)
      ? encuentrosDe(s).map((m) => pegar(`${diaLargo(m.starts_at)}, de ${horaDe(m.starts_at)} a ${horaDe(m.ends_at)}\u00A0h`))
      : [],
    objetivos: objectivesOf(c).map((o) => punto(`${o}.`)),
    temario: syllabusOf(c).map((t) => ({
      numero: t.block ? null : ++n,
      titulo: punto(t.title),
      rotulo: t.block?.label ?? null,
      detalle: t.block?.detail ? norma(pegar(t.block.detail)) : null,
    })),
    ebook: c.modality === "EBOOK",
    incluye: tpl.includes.filter(listo).map((t) => ({ icono: iconoDe(t), texto: t.replace(/\.$/, "") })),
    cursada: tpl.howItWorks.filter(listo).map((p) => {
      const { rotulo, texto } = partirPaso(p);
      return { rotulo, texto: sinViuda(texto) };
    }),
    certificado: tpl.certificate && {
      intro: tpl.certificate.intro,
      tipos: tpl.certificate.tiers.map((t) => ({ nombre: t.name, regla: t.rule })),
    },
    gratis,
    costos: gratis
      ? []
      : [
          { etiqueta: "Para residentes en Argentina", valor: formatARS(c.price), detalle: "Pesos argentinos" },
          ...(c.price_usd ? [{ etiqueta: "Para residentes en otros países", valor: `USD\u00A0${parseFloat(c.price_usd).toLocaleString("es-AR")}`, detalle: "Dólares estadounidenses" }] : []),
        ],
    fechaPrecios: gratis ? null : pegar(`Precios al ${fechaLarga(hoy)}.`),
    pagos,
    recordatorio: manuales.length
      ? pegar(`Si pagás por ${manuales.join(" o ")}, enviá el comprobante a ${CONTACT.email} indicando el nombre del curso.`)
      : null,
    // El descuento de un medio que el curso no ofrece (Western Union) no va.
    beneficios: gratis
      ? []
      : tpl.promos.filter((p) => !/western/i.test(p.detail) || manuales.some((m) => /western/i.test(m))).map((p) => ({ etiqueta: p.ficha.etiqueta, valor: p.detail.match(/\d+\s?%/)?.[0].replace(/\s?%/, "\u00A0%") ?? "", detalle: p.ficha.detalle })),
    url,
    contacto: [
      { icono: "lugar", texto: CONTACT.address, href: null },
      { icono: "telefono", texto: CONTACT.phoneDisplay, href: CONTACT.whatsappUrl },
      { icono: "correo", texto: CONTACT.email, href: CONTACT.emailUrl },
      { icono: "web", texto: "www.elevar.com.ar", href: "https://www.elevar.com.ar" },
    ],
    archivo: `ELEVAR-${c.code.replace(/[^\w-]+/g, "") || "curso"}-ficha.pdf`,
  };
}

/** ¿Va la parte «Información de cursada»? Un webinar gratuito no la tiene. */
export const tieneCursada = (f: FichaCurso) => f.incluye.length > 0 || f.cursada.length > 0 || !!f.certificado || f.costos.length > 0;
