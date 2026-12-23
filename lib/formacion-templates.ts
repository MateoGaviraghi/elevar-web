import type { Course, Modality } from "@/types";
import { pegarTodo } from "@/lib/texto";
import { STRIPE_ENABLED } from "@/lib/pagos";

/**
 * Bloques de la ficha que son iguales en todos los cursos de una modalidad.
 * «Qué incluye» y la cursada son los textos literales de las dos fichas modelo de Laura
 * (2026-11-28; Mateo, 2026-12-23: la web dice lo mismo que la ficha: 360 días, enlace por mail
 * y grabación 15 días). Reemplazan a los de elevar.com.ar. Los webinars no los muestran. En el admin se editan una vez por modalidad, no en cada curso.
 * Lo que falta definir con ELEVAR va como {{CONFIRMAR}}.
 */
export interface ModalityTemplate {
  /** "¿Qué incluye el curso?" */
  includes: string[];
  /** "Modalidad de la cursada": cómo se cursa, paso a paso. */
  howItWorks: string[];
  certificate: { intro: string; tiers: { name: string; rule: string }[] } | null;
  payment: { region: string; methods: string[] }[];
  promos: { title: string; detail: string; /** Cómo se nombra en la ficha en PDF. */ ficha: { etiqueta: string; detalle: string } }[];
}

/** Un paso de la cursada: «Acceso: una vez realizada la inscripción…». `sin`: cómo queda si el curso no da certificado (null = no va). */
type Paso = string | { con: string; sin: string | null };

const INCLUYE_ASYNC = [
  "Presentación PDF para descargar",
  "Video explicativo",
  "Realización de ejercicio final",
  "Consultas ilimitadas (mail y WhatsApp)",
];

const INCLUYE_LIVE = [
  "Presentación PDF para descargar",
  "Grabación disponible por 15 días",
  "Realización de ejercicio final en línea",
  "Consultas ilimitadas (mail y WhatsApp)",
];

const CURSADA_ASYNC: Paso[] = [
  "Modalidad: el curso se desarrolla de manera 100\u00A0% asincrónica, permitiendo que cada participante organice sus tiempos de aprendizaje de acuerdo con su disponibilidad.",
  "Acceso a la plataforma: dentro de las 24 horas de realizado el pago, el participante recibirá las credenciales de acceso a la plataforma de capacitación de ELEVAR.",
  {
    con: "Material de capacitación: a través de la plataforma, el participante podrá visualizar las clases grabadas, descargar la documentación complementaria, realizar el ejercicio final y descargar el certificado.",
    sin: "Material de capacitación: a través de la plataforma, el participante podrá visualizar las clases grabadas, descargar la documentación complementaria y realizar el ejercicio final.",
  },
  "Plazo de cursada: el acceso a la plataforma estará disponible durante 360 días corridos, contados a partir de su habilitación.",
  {
    con: "Finalización y certificación: una vez completadas las actividades requeridas y realizado el ejercicio final, se habilita el certificado correspondiente.",
    sin: null,
  },
  "Vencimiento del acceso: transcurridos los 360 días, el acceso al curso se deshabilitará automáticamente. En caso de no haber finalizado la capacitación, el participante deberá comunicarse con info@elevar.com.ar para solicitar la reactivación del acceso y completar la cursada.",
];

// «con quien dicta el curso»: la ficha de Laura dice «la disertante», y hay cursos que dan hombres.
const CURSADA_LIVE: Paso[] = [
  "Modalidad: el curso se desarrolla de manera virtual en vivo, en la fecha y horario establecidos.",
  "Acceso: una vez realizada la inscripción y confirmado el pago, se enviará por correo electrónico el enlace de acceso a la sala de capacitación.",
  "Interacción: durante el encuentro, los participantes podrán interactuar con quien dicta el curso, compartir experiencias y realizar consultas sobre los temas abordados.",
  "Material de capacitación: presentación en formato PDF para descargar, grabación del encuentro y ejercicio final de evaluación en línea.",
  "Asistencia: los participantes podrán realizar consultas ilimitadas por correo electrónico y WhatsApp.",
  {
    con: "Certificación y acceso a la grabación: dentro de las 48 horas posteriores a la finalización del encuentro en vivo, se enviará por correo electrónico el certificado con firma digital, junto con el enlace de acceso a la grabación del curso, disponible para su visualización durante 15 días.",
    sin: "Acceso a la grabación: dentro de las 48 horas posteriores a la finalización del encuentro en vivo, se enviará por correo electrónico el enlace de acceso a la grabación del curso, disponible para su visualización durante 15 días.",
  },
  {
    con: "Flexibilidad de participación: en caso de que, por algún imprevisto, el participante no pueda asistir al encuentro en vivo o permanecer durante la totalidad de este, recibirá igualmente el certificado, la grabación y el material de capacitación, sin necesidad de realizar una nueva inscripción ni abonar un costo adicional.",
    sin: "Flexibilidad de participación: en caso de que, por algún imprevisto, el participante no pueda asistir al encuentro en vivo o permanecer durante la totalidad de este, recibirá igualmente la grabación y el material de capacitación, sin necesidad de realizar una nueva inscripción ni abonar un costo adicional.",
  },
  "Modalidad alternativa: quienes no puedan participar del encuentro en vivo podrán consultar por la posibilidad de realizar el curso en modalidad asincrónica.",
];

const CURSADA: Partial<Record<Modality, Paso[]>> = { ASYNC: CURSADA_ASYNC, LIVE: CURSADA_LIVE };

const cursadaDe = (modalidad: Modality, conCertificado: boolean): string[] =>
  (CURSADA[modalidad] ?? [])
    .map((p) => (typeof p === "string" ? p : conCertificado ? p.con : p.sin))
    .filter((p): p is string => p !== null);

/** «Acceso: una vez…» → rótulo «Acceso» y su texto. Un paso sin rótulo va entero. */
export function partirPaso(paso: string): { rotulo: string | null; texto: string } {
  const m = paso.match(/^([^:.]{3,60}):\s+([\s\S]+)$/u);
  return m ? { rotulo: m[1], texto: m[2] } : { rotulo: null, texto: paso };
}

const CERTIFICADO: ModalityTemplate["certificate"] = {
  intro: "Se otorga un certificado:",
  tiers: [
    { name: "De participación", rule: "si el puntaje del ejercicio final es menor al 70%" },
    { name: "De aprobación", rule: "si el puntaje del ejercicio final es mayor al 70%" },
  ],
};

const PAGO: ModalityTemplate["payment"] = [
  { region: "Para Argentina", methods: ["Mercado Pago", "Transferencia bancaria"] },
  // PayPal se dejó de lado; Stripe aparece cuando está activo (KAN-42).
  {
    region: "Otros países",
    methods: [...(STRIPE_ENABLED ? ["Tarjeta en dólares (Stripe)"] : []), "Transferencia bancaria", "Western Union"],
  },
];

const PROMOS: ModalityTemplate["promos"] = [
  {
    title: "Promoción grupo de alumnos",
    detail: "brindamos descuento de 10% para grupos a partir de 2 personas.",
    ficha: { etiqueta: "Beneficio para grupos", detalle: "De descuento para grupos a partir de 2 personas" },
  },
  {
    title: "Descuentos medios de pago",
    detail: "realizando el pago desde el exterior mediante Western Union se aplica descuento del 20%.",
    ficha: { etiqueta: "Beneficio para pagos desde el exterior", detalle: "De descuento pagando con Western Union" },
  },
];

const EMPTY: ModalityTemplate = { includes: [], howItWorks: [], certificate: null, payment: [], promos: [] };

/**
 * E-Books (Mateo, 2026-10-19: la ficha se diseña con E-Books). Son una modalidad más
 * desde la página de la lista; ELEVAR todavía no confirmó si existen.
 */
export const EBOOK_TEMPLATE: ModalityTemplate = pegarTodo({
  includes: ["{{CONFIRMAR}} Qué incluye el e-book (formato, páginas)."],
  howItWorks: ["{{CONFIRMAR}} Cómo se recibe el e-book después del pago."],
  certificate: null,
  payment: PAGO,
  promos: [],
});

export const MODALITY_TEMPLATES: Record<Modality, ModalityTemplate> = pegarTodo({
  ASYNC: {
    includes: INCLUYE_ASYNC,
    howItWorks: cursadaDe("ASYNC", true),
    certificate: CERTIFICADO,
    payment: PAGO,
    promos: PROMOS,
  },
  LIVE: {
    includes: INCLUYE_LIVE,
    howItWorks: cursadaDe("LIVE", true),
    certificate: CERTIFICADO,
    payment: PAGO,
    promos: PROMOS,
  },
  // El sitio actual no muestra estos bloques en los webinars (gratuitos).
  WEBINAR: EMPTY,
  EBOOK: EBOOK_TEMPLATE,
});

/**
 * Los bloques de la ficha de un curso: lo propio del curso (cargado en el panel, D-014) encima del texto de su
 * modalidad. Lo que el curso no cambió sale de la modalidad. Un certificado sin tipos = el curso no da certificado.
 * «Cómo es la cursada» y las promociones son siempre los de la modalidad; si el curso no da certificado, sin las
 * frases que lo prometen (Mateo, 2026-11-30: «Sacalo»).
 */
export function plantillaDe(course: Pick<Course, "modality" | "includes" | "certificate" | "payment">): ModalityTemplate {
  const base = MODALITY_TEMPLATES[course.modality] ?? EMPTY;
  if (course.includes == null && course.certificate == null && course.payment == null) return base;
  const propio = pegarTodo({
    includes: course.includes ?? base.includes,
    certificate: course.certificate == null ? base.certificate : course.certificate.tiers.length ? course.certificate : null,
    payment: course.payment ?? base.payment,
  });
  if (!sinCertificado(course)) return { ...base, ...propio };
  const howItWorks = CURSADA[course.modality] ? pegarTodo(cursadaDe(course.modality, false)) : base.howItWorks;
  return { ...base, ...propio, howItWorks };
}

/** El curso dice en el panel que no da certificado (D-014): tipos vacíos. Sin dato propio, vale el de la modalidad. */
export const sinCertificado = (course: Pick<Course, "certificate">) => course.certificate != null && course.certificate.tiers.length === 0;

/** «Certificado de participación o aprobación», armado con los nombres de los tipos («De participación»…). */
export function certificadoEnCorto(cert: NonNullable<ModalityTemplate["certificate"]>): string {
  const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} o ${xs[xs.length - 1]}` : xs[0] ?? "");
  if (cert.tiers.every((t) => /^de\s/i.test(t.name))) return `Certificado de ${lista(cert.tiers.map((t) => t.name.replace(/^de\s+/i, "").toLowerCase()))}`;
  return `Certificado: ${lista(cert.tiers.map((t) => t.name))}`;
}
