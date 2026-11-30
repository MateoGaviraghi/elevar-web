import type { Course, Modality } from "@/types";
import { pegarTodo } from "@/lib/texto";
import { STRIPE_ENABLED } from "@/lib/pagos";

/**
 * Bloques de la ficha que son iguales en todos los cursos de una modalidad.
 * Textos literales de elevar.com.ar (relevados el 2026-10-19): en el sitio actual
 * se repiten idénticos en los 48 asincrónicos y en los 14 en vivo; los webinars no
 * los muestran. En el admin se editan una vez por modalidad, no en cada curso.
 * Lo que falta definir con ELEVAR va como {{CONFIRMAR}}.
 */
export interface ModalityTemplate {
  /** "¿Qué incluye el curso?" */
  includes: string[];
  /** "Modalidad de la cursada": cómo se cursa, paso a paso. */
  howItWorks: string[];
  certificate: { intro: string; tiers: { name: string; rule: string }[] } | null;
  payment: { region: string; methods: string[] }[];
  promos: { title: string; detail: string }[];
}

const INCLUYE = [
  "Presentación en formato pdf para descargar.",
  "Video explicativo generado en el encuentro del curso.",
  "Ejercicio final.",
  "Acceso a email y WhatsApp para dudas o consultas de forma ilimitada.",
];

const ACCESO =
  "El acceso a la plataforma para realizar la cursada se brinda dentro de las 24 h. de realizado el pago y se encuentra disponible por 90 días corridos. Pasada dicha fecha, el acceso a la plataforma se invalida automáticamente, por lo que será necesario solicitar acceso a info@elevar.com.ar para culminar el curso y obtener el certificado.";

const PLATAFORMA =
  "Una vez realizado el pago, se comparte un usuario y contraseña para ingresar a la plataforma de capacitación de ELEVAR donde el alumno podrá descargar documentación, visualizar el video generado y realizar el ejercicio final.";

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
  },
  {
    title: "Descuentos medios de pago",
    detail: "realizando el pago desde el exterior mediante Western Union se aplica descuento del 20%.",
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
    includes: INCLUYE,
    howItWorks: [
      "El curso se realiza en modalidad asincrónica.",
      PLATAFORMA,
      "El curso finaliza con la realización del ejercicio final y la emisión del certificado.",
      ACCESO,
    ],
    certificate: CERTIFICADO,
    payment: PAGO,
    promos: PROMOS,
  },
  LIVE: {
    includes: INCLUYE,
    howItWorks: [
      "El curso se realiza en modalidad virtual en vivo.",
      PLATAFORMA,
      "El enlace para ingresar a la sala de capacitación en el día estipulado es compartido en la plataforma de capacitación de ELEVAR.",
      "El curso finaliza con la emisión del certificado.",
      ACCESO,
    ],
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
  const howItWorks = base.howItWorks
    .filter((t) => !/^El\scurso\sfinaliza\scon\sla\semisión\sdel\scertificado\.$/u.test(t))
    .map((t) => t.replace(/\sy\sla\semisión\sdel\scertificado\./u, ".").replace(/\sy\sobtener\sel\scertificado\./u, "."));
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
