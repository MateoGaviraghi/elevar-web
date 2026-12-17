import { pegarTodo, sinViuda } from "@/lib/texto";

// Servicios de ELEVAR (2026-11-03, versión "Bandas" elegida por Mateo). Revisión 2.0
// (2026-12-16): los cinco servicios, sus nombres y sus párrafos son los de Laura (Excel
// «Revision 2.0», fila 20), literales: `frase` es la primera oración y `desc` el párrafo
// entero. Los textos de elevar.com.ar quedan como cuerpo de cada página. Texto completo de
// elevar.com.ar/servicios/*, copiado de las páginas reales (solo se corrigieron tildes y
// erratas del original), más los títulos y bajadas de Laura (revisión 1.0). Las fotos son
// las de muestra (`/assets/mockup`) hasta tener las reales {{CONFIRMAR}}.

export type Bloque =
  | { kind: "texto"; parrafos: string[] }
  | { kind: "lista"; titulo: string; items: string[] }
  | { kind: "items"; titulo: string; items: { t: string; d: string; img: string }[] }
  | { kind: "sectores"; titulo: string; items: { t: string; img: string }[]; nota: string[] };

export interface Servicio {
  id: string;
  /** Nombre corto (menú y listados). */
  nombre: string;
  /** Título de Laura. */
  titulo: string;
  /** Línea corta, del texto de servicios del inicio de elevar.com.ar. */
  frase: string;
  /** Bajada de Laura. */
  desc: string;
  pictogram: string;
  bloques: Bloque[];
  cta: { label: string; href: string };
  foto: string;
}

const P = "/assets/servicios/";

/** Ninguna palabra sola en la última línea: sinViuda() en cada texto, salvo el nombre
 * corto (filas grandes que tienen que poder partir en el celular), los títulos de los puntos
 * (`t`: van en columnas angostas, y «Implementaciones dinámicas» o «Ensayos farmacéuticos»
 * pegados no entraban y se salían de la celda; los cuida text-wrap: pretty) y las rutas. */
const NO_TOCAR = new Set(["id", "nombre", "t", "pictogram", "foto", "img", "href", "kind"]);
function sinViudas<T>(d: T): T {
  if (typeof d === "string") return sinViuda(d) as T;
  if (Array.isArray(d)) return d.map(sinViudas) as T;
  if (d && typeof d === "object")
    return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, NO_TOCAR.has(k) ? v : sinViudas(v)])) as T;
  return d;
}

const DATOS: Servicio[] = sinViudas(pegarTodo([
  {
    id: "acreditacion-iso-17025",
    nombre: "Acreditación de laboratorios",
    titulo: "Acreditación de laboratorios",
    frase: "Acompañamos a laboratorios de ensayo y calibración en los procesos de obtención, mantenimiento y ampliación de la acreditación bajo la norma ISO/IEC 17025.",
    desc: "Acompañamos a laboratorios de ensayo y calibración en los procesos de obtención, mantenimiento y ampliación de la acreditación bajo la norma ISO/IEC 17025. Brindamos asesoramiento especializado en cada etapa del proceso, fortaleciendo las competencias técnicas y de gestión necesarias para demostrar la confiabilidad de sus actividades y resultados.",
    pictogram: `${P}pictograma1.3_acreditacion.png`,
    foto: "/assets/mockup/m6.jpg",
    bloques: [
      {
        kind: "texto",
        parrafos: [
          "En ocasiones, buscando reconocimiento, posicionamiento en el mercado, cubrir la necesidad de un cliente, entre otros motivos, los laboratorios buscan acreditar la norma ISO/IEC 17025 en un alcance definido.",
        ],
      },
      {
        kind: "lista",
        titulo: "Para una acreditación exitosa, ELEVAR te ofrece",
        items: [
          "Adecuación del sistema de calidad en función de los lineamientos establecidos en los documentos de acreditación propios de cada organismo.",
          "Acompañamiento en la resolución de la documentación a presentar ante el organismo de acreditación.",
          "Acompañamiento en auditorías de acreditación y/o mantenimiento.",
        ],
      },
    ],
    cta: { label: "Solicitar este servicio", href: "/contacto" },
  },
  {
    id: "implementacion-y-gestion",
    nombre: "Implementación y gestión de sistemas de calidad",
    titulo: "Implementación y gestión de sistemas de calidad",
    frase: "Acompañamos a las organizaciones en el diseño, implementación, mantenimiento y mejora de sus sistemas de gestión, de acuerdo con los requisitos normativos aplicables.",
    desc: "Acompañamos a las organizaciones en el diseño, implementación, mantenimiento y mejora de sus sistemas de gestión, de acuerdo con los requisitos normativos aplicables. Brindamos soluciones personalizadas y servicios de gestión de calidad externa, integrándonos a los equipos de trabajo para optimizar recursos, fortalecer procesos y promover sistemas de gestión funcionales, dinámicos y sostenibles.",
    pictogram: `${P}pictograma1.4_implementacion.png`,
    foto: "/assets/mockup/m4.jpg",
    bloques: [
      {
        kind: "texto",
        parrafos: [
          "Contamos con respaldo normativo y una trayectoria mayor a 20 años en empresas privadas y organismos públicos de la República Argentina y América Latina.",
          "Cuando trabajamos en un laboratorio, necesitamos tener una guía o respaldo documental que permita organizar las actividades y cumplir con parámetros que aseguren los resultados ofrecidos. Para ello, una de las mejores formas es implementar un sistema de gestión de calidad a partir de una normativa de referencia.",
          "Desde ELEVAR acompañamos para implementar y mejorar los sistemas de gestión de los laboratorios basados en la norma internacionalmente reconocida ISO/IEC 17025 en su versión vigente.",
          "Los laboratorios necesitan asegurar que su sistema de gestión de calidad represente las actividades de la rutina, se fortalezca en el tiempo y permita la mejora continua.",
        ],
      },
      {
        kind: "items",
        titulo: "Nuestras implementaciones tienen estas ventajas",
        items: [
          { t: "Visitas y reuniones presenciales a los laboratorios", d: "Para conocer e identificar situaciones reales y, a partir de ellas, plantear la mejor alternativa de implementación normativa.", img: `${P}pictograma5.1_visitas.png` },
          { t: "Confidencialidad de la información compartida", d: "Mediante compromisos firmados con anterioridad al comienzo de la implementación.", img: `${P}pictograma5.2_confidencialidad.png` },
          { t: "Uso de TICs (Tecnologías de la Información y la Comunicación)", d: "Para reuniones de trabajo con empresas lejos de nuestra sede, o simplemente empresas que no disponen de tiempo para reuniones presenciales.", img: `${P}pictograma5.3_tics.png` },
          { t: "Implementaciones dinámicas", d: "Adaptadas a las actividades y horarios de los laboratorios.", img: `${P}pictograma5.4_implementaciones.png` },
          { t: "Reuniones globales", d: "Donde se involucra a todo el personal necesario del laboratorio, generando compromiso interno para cada actividad planteada en la implementación.", img: `${P}pictograma5.5_reuniones.png` },
        ],
      },
      {
        kind: "lista",
        titulo: "Ofrecemos acompañamiento en",
        items: [
          "Transición de la norma ISO/IEC 17025 desde su versión 2005 a 2017. Asesoramiento y acompañamiento en el proceso de acreditación.",
          "Identificación de riesgos y oportunidades.",
          "Redacción y resolución de no conformidades.",
          "Revisión y adecuación de documentos del sistema de gestión de calidad.",
          "Elaboración de informes de revisión por la dirección.",
          "Establecimiento y seguimiento de objetivos e indicadores de desempeño.",
          "Consultoría integral en la adecuación de los numerales de la norma en las actividades del laboratorio.",
          "Evaluación de proveedores de calibración, ensayo o subcontratistas.",
          "Seguimiento de programas de calibraciones y auditorías.",
        ],
      },
    ],
    cta: { label: "Solicitar este servicio", href: "/contacto" },
  },
  {
    id: "auditorias-internas",
    nombre: "Auditorías",
    titulo: "Auditorías",
    frase: "Realizamos auditorías con un enfoque objetivo, técnico y orientado a la mejora continua.",
    desc: "Realizamos auditorías con un enfoque objetivo, técnico y orientado a la mejora continua. Evaluamos el cumplimiento normativo, la eficacia de los sistemas de gestión y la competencia técnica, identificando fortalezas y oportunidades de mejora que aporten valor a la organización. Ofrecemos modalidades presenciales, totalmente remotas e híbridas, de acuerdo con las características y necesidades de cada proyecto.",
    pictogram: `${P}pictograma1.5_auditorias.png`,
    foto: "/assets/mockup/m8.jpg",
    bloques: [
      {
        kind: "texto",
        parrafos: [
          "ELEVAR ofrece auditorías internas para sistemas de calidad basados en ISO/IEC 17025 o sistemas de calidad combinados de ISO/IEC 17025 e ISO 9001. Nuestros auditores se encuentran formados en base a la norma ISO 19011, y generan cada plan de auditoría en función de sus directrices.",
          "El equipo de auditores se conforma particularmente para cada caso, brindando una dinámica capaz de generar un espacio no sólo de cumplimiento normativo, sino también de mejora continua.",
          "Contamos con expertos técnicos en áreas específicas, cubriendo alcances relacionados con ensayos microbiológicos y fisicoquímicos en matrices varias, como también en calibraciones de diferentes magnitudes.",
        ],
      },
      {
        kind: "items",
        titulo: "Nuestro servicio de auditoría cubre",
        items: [
          { t: "Auditorías de diagnóstico", d: "Para conocer el estado puntual de un proceso o actividad, de modo que una futura implementación normativa, asistencia técnica o acompañamiento de acreditación sea real y efectivo.", img: `${P}lupa-ojo-color2.png` },
          { t: "Auditorías internas", d: "Como apoyo en el crecimiento y la mejora del laboratorio.", img: `${P}papel-lapiz-auditoria-color.png` },
          { t: "Acompañamiento", d: "En auditorías de tercera parte (entes de acreditación) como de segunda parte (clientes y otras partes interesadas).", img: `${P}personas-de-frente2-color.png` },
        ],
      },
    ],
    cta: { label: "Solicitar este servicio", href: "/contacto" },
  },
  {
    id: "asistencia-tecnica",
    nombre: "Asistencia técnica",
    titulo: "Asistencia técnica",
    frase: "Ofrecemos soluciones especializadas para abordar los desafíos técnicos de los laboratorios.",
    desc: "Ofrecemos soluciones especializadas para abordar los desafíos técnicos de los laboratorios. Contamos con un equipo interdisciplinario de profesionales que aportan conocimientos y experiencia en metodologías analíticas, validación y verificación de métodos, metrología, herramientas estadísticas y aseguramiento de la validez de los resultados.",
    pictogram: `${P}pictograma1.2_asistencia.png`,
    foto: "/assets/mockup/m1.jpg",
    bloques: [
      {
        kind: "texto",
        parrafos: [
          "Contamos con respaldo normativo y una trayectoria mayor a 20 años en empresas privadas y organismos públicos de la República Argentina y América Latina.",
        ],
      },
      {
        kind: "sectores",
        titulo: "Acompañamos laboratorios de",
        items: [
          { t: "Aguas y efluentes", img: `${P}pictograma4.1_gota.png` },
          { t: "Alimentos", img: `${P}pictograma4.2_alimentos.png` },
          { t: "Ambiente (suelo y aire)", img: `${P}pictograma4.3_ambiente.png` },
          { t: "Minería", img: `${P}pictograma4.4_mineria.png` },
          { t: "Ensayos clínicos", img: `${P}pictograma4.5_clinicos.png` },
          { t: "Compuestos orgánicos e inorgánicos", img: `${P}pictograma4.6_compuestos.png` },
          { t: "Ensayos farmacéuticos", img: `${P}pictograma4.7_farmaceuticos.png` },
          { t: "Calibraciones en diferentes magnitudes", img: `${P}pictograma4.8_calibraciones.png` },
        ],
        nota: ["Laboratorios de ensayo (microbiológicos y fisicoquímicos)", "Laboratorios de calibración"],
      },
    ],
    cta: { label: "Solicitar este servicio", href: "/contacto" },
  },
  {
    id: "metrologia-legal",
    nombre: "Metrología legal",
    titulo: "Metrología legal",
    frase: "Brindamos asesoramiento técnico y normativo a organizaciones que desarrollan actividades en el ámbito de la metrología legal.",
    desc: "Brindamos asesoramiento técnico y normativo a organizaciones que desarrollan actividades en el ámbito de la metrología legal. Acompañamos la implementación de requisitos reglamentarios, el desarrollo de procedimientos técnicos y los procesos de acreditación de laboratorios dedicados a la verificación de instrumentos de medición sujetos a control metrológico legal.",
    // Pictograma y foto de muestra hasta que Laura mande los suyos {{CONFIRMAR}}.
    pictogram: `${P}pictograma4.8_calibraciones.png`,
    foto: "/assets/mockup/m3.jpg",
    bloques: [],
    cta: { label: "Solicitar este servicio", href: "/contacto" },
  },
]));

/** En el orden de Laura (Excel «Revision 2.0», fila 20). */
const ORDEN = ["implementacion-y-gestion", "acreditacion-iso-17025", "asistencia-tecnica", "metrologia-legal", "auditorias-internas"];
export const SERVICIOS = ORDEN.map((id) => DATOS.find((s) => s.id === id)!);

/** Cabecera del listado: la presentación de Laura (Revision 2.0); la primera oración es el título. */
export const INTRO = pegarTodo({
  titulo: "Servicios",
  bajada: "En ELEVAR brindamos soluciones integrales de consultoría, asistencia técnica y gestión para laboratorios y organizaciones.",
  texto: sinViuda("Combinamos experiencia, conocimiento especializado y herramientas de trabajo para responder a las necesidades de cada cliente, contribuyendo a su desarrollo, fortalecimiento y mejora continua."),
});

/** Lema del inicio de elevar.com.ar ("RESPALDO Y CONFIANZA / Especialistas en Gestión de Calidad"), en líneas. */
export const LEMA = ["Especialistas en", "Gestión de Calidad."];

/** Datos de contacto del pie de elevar.com.ar. */
export const CONTACTO = {
  pregunta: "¿Tiene alguna consulta?",
  tel: "(+54) 9 3446 507779",
  telHref: "tel:+5493446507779",
  mail: "info@elevar.com.ar",
};

export const CIERRE = pegarTodo({
  titulo: "¿Querés evaluar el sistema de tu laboratorio?",
  boton: "Hablar con ELEVAR",
});

export function servicio(id: string) {
  return SERVICIOS.find((s) => s.id === id);
}

export const hrefServicio = (id: string) => `/servicios/${id}`;

export type Punto = { t: string; d?: string; img?: string };

export type Incluye = { titulo: string; puntos: Punto[]; nota?: string[]; sectores: boolean };

/** Los bloques de "qué incluye" de un servicio (todos los que no son texto), como puntos. */
export function incluye(s: Servicio): Incluye[] {
  return s.bloques.flatMap((b): Incluye[] => {
    if (b.kind === "texto") return [];
    if (b.kind === "lista") return [{ titulo: b.titulo, puntos: b.items.map((t) => ({ t })), sectores: false }];
    if (b.kind === "items") return [{ titulo: b.titulo, puntos: b.items, sectores: false }];
    return [{ titulo: b.titulo, puntos: b.items, nota: b.nota, sectores: true }];
  });
}

/** El párrafo de Laura sin su primera oración (esa va en la portada del servicio). */
export const restoDesc = (s: Servicio) => s.desc.slice(s.frase.length).trim();

export const parrafos = (s: Servicio) => s.bloques.flatMap((b) => (b.kind === "texto" ? b.parrafos : []));
