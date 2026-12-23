/**
 * Tipos del panel: copian campo por campo las respuestas de Django (elevar-backend/panel).
 * Si cambia un serializer o una vista, cambia este archivo en el mismo PR (08-CODIGO).
 */

export type Rol = "admin";

/** POST ingreso/ → paso siguiente. */
export interface IngresoRespuesta {
  /** "listo": entra sin segundo factor (D-017). */
  paso: "codigo" | "primer-ingreso" | "listo";
}

/** GET yo/ (YoSerializer). */
export interface Yo {
  nombre: string;
  correo: string;
  rol: Rol;
  segundo_factor_listo: boolean;
  cambiar_clave: boolean;
  /** D-017: entra solo con contraseña hasta que se le active el código. */
  sin_segundo_factor: boolean;
}

/** GET primer-ingreso/ (panel.ingreso.datos_primer_ingreso). */
export interface PrimerIngresoDatos {
  otpauth_url: string;
  /** Imagen SVG en una dirección data:, para un <img>. */
  qr: string;
  /** La clave en base32, para cargarla a mano. */
  clave: string;
  cambiar_clave: boolean;
  /** D-017: solo se elige la contraseña, sin QR. */
  sin_segundo_factor: boolean;
}

/** POST primer-ingreso/ → los 10 códigos de respaldo, una sola vez. */
export interface PrimerIngresoRespuesta {
  codigos_respaldo: string[];
}

/** Formato común de error del backend (core/exceptions.py). */
export interface ErrorApi {
  error: {
    code: string;
    message: string;
    field_errors?: Record<string, string[]>;
  };
}

// --- Listas paginadas (core/pagination.py y CursorPagination de la auditoría) ----------------

export interface Pagina<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface EventoHistorial {
  fecha: string;
  persona: string;
  accion: string;
  detalle: Record<string, unknown>;
}

// --- Inicio --------------------------------------------------------------------------------

export interface Inicio {
  consultas_nuevas: number;
  ordenes_sin_cumplir: number;
  proxima_fecha: {
    id: number;
    curso: string;
    modalidad: Modalidad;
    inicio: string;
    inscriptos: number;
    cupo: number | null;
  } | null;
  consultas_viejas: Pick<ConsultaFila, "id" | "created_at" | "name" | "company" | "source" | "subject">[];
  // Los gráficos del Inicio (2026-11-24): solo lo que tiene historia, todo de la base.
  consultas_dias: { dia: string; n: number }[]; // últimos 30 días, hoy al final
  consultas_dias_antes: { dia: string; n: number }[]; // los 30 anteriores
  compras_meses: { mes: string; cantidad: number; montos: Record<string, string> }[]; // 12 meses, por moneda
  cursos_mas_vendidos: { cursos: { id: number; codigo: string; curso: string; lugares: number }[]; resto: number };
  proximas_fechas: NonNullable<Inicio["proxima_fecha"]>[];
  // Los tres pisos (2026-11-24, segunda pasada).
  arrepentimientos: { id: number; name: string; created_at: string; vence: string }[]; // sin contestar, vencen a las 24 h
  // Las compras pagadas que hay que resolver ahora; una en vivo cuenta desde 3 días antes de empezar (D-027).
  sin_acceso_desde: string | null; // desde cuándo espera la más vieja de esas
  accesos_ahora: number;
  accesos_atrasados: number;
  compras_sin_completar: {
    cantidad: number;
    ordenes: { public_id: string; created_at: string; buyer_name: string; total: string; currency: string; status: string; payment_method: string }[];
  };
  ritmo_inscripcion: { dia: string; n: number }[]; // inscriptos acumulados de la próxima fecha (solo webinars)
  consultas_por_origen: { origen: OrigenConsulta; n: number }[]; // últimos 90 días
  webinar_a_compra: { inscriptos: number; compraron: number }; // últimos 12 meses, cruzado por correo
  tiempo_respuesta: { mediana_horas: number | null; medidas: number; mediana_horas_antes: number | null; medidas_antes: number };
  /** Problemas de cobro e inscripción (2026-11-27), de lo más grave a lo menos: van a la pila «Urgente». */
  avisos_cobro: AvisoCobro[];
}

// --- Avisos de cobro (2026-11-27, docs/dashboard/ALERTAS.md) -------------------------------

export type TipoAviso =
  | "MONTO_DISTINTO" | "SIN_LUGAR" | "CONFIRMACION_FALLIDA" | "ALERTA_FALLIDA"
  | "PAGO_SIN_ORDEN" | "DEVOLUCION_PARCIAL" | "DEVOLUCION_OTRO_PAGO" | "LUGARES_SIN_NOMBRE";

export interface AvisoCobro {
  /** null en los calculados (lugares sin nombre): no se resuelven ni se posponen. */
  id: number | null;
  clave: string;
  tipo: TipoAviso;
  nivel: "grave" | "atencion";
  orden: string | null;
  numero: string;
  quien: string;
  medio: MedioDePago | "";
  /** El número del pago en Mercado Pago o Stripe, para buscarlo allá. */
  pago: string;
  detalle: Record<string, string | number | null>;
  creado: string;
  pospuesto_hasta: string | null;
  se_resuelve: boolean;
  se_reenvia: boolean;
  /** Falso en una transferencia o un Western Union sin confirmar: el mail que falló era el de los datos para pagar. */
  orden_pagada: boolean;
}

// --- Consultas (etapa 3) -------------------------------------------------------------------

export type EstadoConsulta = "NEW" | "CONTACTED" | "CLOSED";
export type OrigenConsulta = "CONTACTO" | "COMUNIDAD" | "WEBINAR" | "ARREPENTIMIENTO";

/** ConsultaListaSerializer: sin mensaje, correo ni teléfono. */
export interface ConsultaFila {
  id: number;
  created_at: string;
  name: string;
  company: string;
  source: OrigenConsulta;
  subject: string;
  status: EstadoConsulta;
  /** Solo los pedidos de arrepentimiento: hasta cuándo hay para contestar (24 h, Res. 424/2020). */
  vence: string | null;
}

/** La banda de Consultas y la pestaña «Cuándo llegan». */
export interface ConsultaCifras {
  sin_contestar: number;
  arrepentimiento: number;
  vencidos: number;
  contactadas: number;
  cerradas: number;
  dias_mapa: number;
  por_hora: { dia: number; hora: number; n: number }[];
}

export interface ConsultaDetalle extends ConsultaFila {
  updated_at: string;
  email: string;
  phone: string;
  message: string;
  historial: EventoHistorial[];
}

// --- Auditoría y Mi cuenta (etapa 4) -------------------------------------------------------

export interface Evento {
  id: number;
  created_at: string;
  persona: string;
  accion: string;
  entidad: string;
  entidad_id: string;
  detalle: Record<string, unknown>;
  ip: string | null;
}

export interface AuditoriaCifras {
  total: number;
  hoy: number;
  semana: number;
  ingresos: number;
  fallidos: number;
  cursos: number;
  atencion: number;
}

export interface MiCuenta {
  nombre: string;
  correo: string;
  rol: string;
  creada_en: string;
  segundo_factor_listo: boolean;
  codigos_sin_usar: number;
  sesiones: number;
}

export interface SesionAbierta {
  id: string;
  dispositivo: string;
  ingreso_en: string | null;
  ultimo_uso_en: string | null;
  actual: boolean;
  /** «Mantener la sesión en este equipo»: dura hasta `vence_en` sin corte por inactividad. */
  recordada: boolean;
  vence_en: string | null;
}

// --- Inscripciones (etapa 5) ---------------------------------------------------------------

export type Modalidad = "ASYNC" | "LIVE" | "WEBINAR" | "EBOOK" | "WORKSHOP";
export type EstadoFecha = "SCHEDULED" | "CANCELLED" | "FINISHED";

export interface FechaInscripciones {
  id: number;
  curso: string;
  codigo: string;
  modalidad: Modalidad;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  seats_taken: number;
  status: EstadoFecha;
  /** En un webinar, los anotados; en un curso en vivo, los lugares pagos (como el Inicio). */
  inscriptos: number;
  curso_id: number;
  /** Encuentros de la edición (D-013); vacío = un solo día. */
  encuentros: Encuentro[];
}

export interface InscripcionCifras {
  proximas: number;
  semana: number;
  llenas: number;
  pasadas: number;
  personas_proximas: number;
}

/** Quién viene a una fecha: en un webinar, el que se anotó; en vivo, un participante de una orden pagada.
 *  `comprador` + `sin_nombre`: los lugares de una orden que no cargó a sus participantes. */
export interface PersonaInscripta {
  nombre: string;
  correo: string;
  fecha: string;
  orden: string | null;
  numero: string;
  sin_nombre: number;
  comprador: boolean;
  /** En vivo, el de quien compró (`telefono_de`); en un webinar, el que dejó al anotarse. Puede venir vacío. */
  telefono: string;
  telefono_de: string;
}

export interface Inscripto {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

// --- Cursos (etapa 6) ----------------------------------------------------------------------

export interface CursoFila {
  id: number;
  code: string;
  title: string;
  modality: Modalidad;
  /** Plata: texto con dos decimales («48000.00»). */
  price: string;
  currency: string;
  is_published: boolean;
  proxima_fecha: string | null;
  price_usd: string | null;
  is_featured: boolean;
  badge: "" | "NUEVO" | "PROXIMO";
  category: number;
  category_nombre: string;
}

/** La banda de Cursos: las cuatro cifras que filtran y el total. */
export interface CursoCifras {
  total: number;
  publicados: number;
  borradores: number;
  con_fecha: number;
  sin_fecha: number;
}

export interface CursoDatos {
  code: string;
  title: string;
  slug: string;
  summary: string;
  lead: string;
  description: string;
  objectives: string;
  syllabus: string[];
  category: number;
  modality: Modalidad;
  price: string;
  price_usd: string | null;
  currency: string;
  level: string;
  duration_hours: number | null;
  instructor_names: string;
  instructor_role: string;
  pdf_url: string;
  code_suffix: string;
  position: number;
  is_published: boolean;
  is_featured: boolean;
  badge: "" | "NUEVO" | "PROXIMO";
  /** Tope total de lugares del curso, sumando todas sus fechas (D-012); null = sin tope. */
  capacity: number | null;
  /** Contenido propio del curso (D-014); null = el texto de su modalidad. */
  includes: string[] | null;
  /** `tiers` vacío = el curso no da certificado. */
  certificate: { intro: string; tiers: { name: string; rule: string }[] } | null;
  payment: { region: string; methods: string[] }[] | null;
}

/** Un encuentro de una fecha en vivo (D-013). */
export interface Encuentro {
  starts_at: string;
  ends_at: string;
}

export interface Fecha {
  id: number;
  starts_at: string;
  ends_at: string;
  /** Vacío = un solo día (el de starts_at y ends_at). Al guardar se mandan siempre, con uno al menos. */
  encuentros: Encuentro[];
  timezone: string;
  capacity: number | null;
  seats_taken: number;
  status: EstadoFecha;
  inscriptos: number;
  compras: number;
}

export interface CursoDetalle extends CursoDatos {
  id: number;
  /** Lugares cobrados de todas las fechas (cuenta para el tope). */
  seats_taken: number;
  category_nombre: string;
  created_at: string;
  updated_at: string;
  fechas: Fecha[];
  historial: EventoHistorial[];
}

export interface Categoria {
  id: number;
  name: string;
}

// --- Órdenes (etapa 7) ---------------------------------------------------------------------

export type EstadoOrden = "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "FULFILLED";

/** TRANSFER y WESTERNUNION: los cobra ELEVAR a mano desde el sitio y se confirman en la tarjeta (D-020). */
export type MedioDePago = "MERCADOPAGO" | "STRIPE" | "MANUAL" | "TRANSFER" | "WESTERNUNION";
export type FormaManual = "TRANSFERENCIA" | "FACTURA" | "EFECTIVO" | "OTRO";

export interface OrdenFila {
  public_id: string;
  /** Primer encuentro, solo si toda la compra es en vivo y con fecha (D-027). */
  empieza: string | null;
  /** Hasta cuándo hay para dar el acceso o mandar el enlace. */
  vence: string;
  /** El número corto que ve el comprador: los primeros 8 caracteres en mayúsculas («F66DC23D»). */
  numero: string;
  created_at: string;
  paid_at: string | null;
  /** Devolución total o contracargo avisado por Mercado Pago o Stripe: el estado no cambia. */
  refunded_at: string | null;
  buyer_name: string;
  cursos: string[];
  total: string;
  currency: string;
  status: EstadoOrden;
  payment_method: MedioDePago;
}

export interface OrdenCifras {
  falta_acceso: number;
  /** De las que esperan el acceso, las que tienen el plazo vencido (D-027). */
  demoradas: number;
  sin_completar: number;
  /** Transferencias o Western Union que esperan el comprobante (D-020). */
  esperan_comprobante: number;
  cumplidas: number;
  devueltas: number;
  /** Órdenes con algún aviso de cobro para mirar, y pagos que no son de ninguna orden. */
  a_revisar: number;
  pagos_sin_orden: number;
  /** Lo cobrado en el mes, una fila por moneda: nunca se suman pesos con dólares. */
  cobrado_mes: { moneda: string; cantidad: number; suma: string }[];
}

export interface Contadores {
  consultas: number;
  ordenes: number;
}

export interface Totales {
  cantidad: number;
  por_moneda: { moneda: string; cantidad: number; suma: string }[];
}

export interface OtraCompra {
  public_id: string;
  numero: string;
  status: EstadoOrden;
  payment_method: MedioDePago;
  created_at: string;
  refunded_at: string | null;
  total: string;
  currency: string;
  cursos: string[];
}

export interface OrdenDetalle {
  public_id: string;
  numero: string;
  status: EstadoOrden;
  created_at: string;
  paid_at: string | null;
  fulfilled_at: string | null;
  refunded_at: string | null;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string;
  buyer_company: string;
  dni_enmascarado: string;
  /** Marcó «Necesito factura» en el checkout (revisión 2.0, tanda 2 del sitio). */
  pidio_factura: boolean;
  /** «**-*****678-6», o vacío si no dejó CUIT. Completo con `verCuit`, que queda en la auditoría. */
  cuit_enmascarado: string;
  items: {
    title_snapshot: string;
    fecha: string | null;
    quantity: number;
    unit_price: string;
    total: string;
    participantes: { nombre: string; correo: string }[];
  }[];
  /** Qué le toca hacer a ELEVAR según lo comprado (D-026): el alta en el aula, el enlace del curso en vivo o los dos. */
  como_sigue: { aula: boolean; vivo: boolean; vivo_certificado: boolean };
  subtotal: string;
  discount_total: string;
  discount_label: string;
  total: string;
  currency: string;
  payment_method: MedioDePago;
  mp_payment_id: string;
  mp_status: string;
  stripe_payment_intent_id: string;
  admin_notes: string;
  /** Venta a mano (2026-11-27); vacíos en las órdenes del sitio. */
  forma_manual: FormaManual | "";
  comprobante: string;
  motivo_precio: string;
  cargada_por: string | null;
  historial: EventoHistorial[];
  /** Solo en una compra sin completar que se puede recordar (D-023); null en el resto. */
  recordatorio: {
    puede: boolean;
    motivo: "" | "TEMPRANO" | "YA_ENVIADO" | "YA_NO_SE_VENDE";
    desde: string | null;
    enviado_en: string | null;
  } | null;
  /** Las otras órdenes hechas con el mismo correo: hasta 10, la más nueva primero. */
  otras_compras: { cantidad: number; ordenes: OtraCompra[] };
  avisos: AvisoCobro[];
}

// --- Cobros y venta a mano (2026-11-27) -------------------------------------------------------

export type EstadoCobro = "COBRADOS" | "DEVUELTOS" | "A_MANO" | "TODOS";

export interface CobroFila {
  public_id: string;
  numero: string;
  paid_at: string;
  refunded_at: string | null;
  buyer_name: string;
  buyer_company: string;
  cursos: string[];
  lugares: number;
  total: string;
  currency: string;
  payment_method: MedioDePago;
  forma_manual: FormaManual | "";
  numero_pago: string;
}

export interface CobroMoneda {
  moneda: "ARS" | "USD";
  cobrado: string;
  cantidad: number;
  ticket: string | null;
  mes_anterior: string;
  devuelto: string;
  devueltos: number;
}

export interface CobroCifras {
  /** «2026-11» */
  mes: string;
  por_moneda: CobroMoneda[];
  cobrados: number;
  devueltos: number;
  a_mano: number;
  todos: number;
}

export interface CobroCeldaMes {
  suma: string;
  cantidad: number;
  por_medio: Partial<Record<MedioDePago, string>>;
  devuelto: string;
}

export interface CobroMes {
  mes: string;
  ARS: CobroCeldaMes;
  USD: CobroCeldaMes;
}

export interface CobroCurso {
  id: number;
  codigo: string;
  curso: string;
  lugares: number;
  suma: string;
}

export type CobroCursos = Record<"ARS" | "USD", { cursos: CobroCurso[]; resto: string; resto_cursos: number }>;

export interface VentaOpciones {
  promo: { desde: number; porcentaje: string; nombre: string };
  dias_atras: number;
  cursos: {
    id: number;
    codigo: string;
    curso: string;
    modalidad: string;
    publicado: boolean;
    precio: string;
    precio_usd: string | null;
    /** Lo que queda del tope total del curso; null = sin tope. */
    libres: number | null;
    fechas: { id: number; inicio: string; libres: number | null; cupo: number | null }[];
  }[];
}

export interface VentaDatos {
  nombre: string;
  correo: string;
  telefono: string;
  empresa: string;
  dni: string;
  curso: number;
  fecha: number | null;
  cantidad: number;
  moneda: "ARS" | "USD";
  total: string;
  forma: FormaManual;
  comprobante: string;
  fecha_cobro: string;
  motivo: string;
  participantes: { nombre: string; correo: string }[];
  clave: string;
  confirmar: boolean;
}

// --- Blog (revisión 2.0, tanda 4, D-022) ------------------------------------------------------------

export interface NotaFila {
  id: number;
  slug: string;
  title: string;
  teaser: string;
  /** Nombre de la foto de la galería: `public/assets/blog/fotos/<foto>.webp`. */
  foto: string;
  /** Día, `AAAA-MM-DD`. */
  fecha: string;
  is_published: boolean;
  is_pinned: boolean;
  updated_at: string;
}

export interface NotaCifras {
  total: number;
  publicadas: number;
  borradores: number;
  /** El título de la nota fijada, o null. */
  fijada: string | null;
}

export interface NotaDatos {
  slug: string;
  title: string;
  hook: string;
  teaser: string;
  category: string;
  /** Texto con marcas: «## » subtítulo, «- » viñeta, el resto párrafo. Un renglón por bloque. */
  body: string;
  foto: string;
  fecha: string;
  is_published: boolean;
  is_pinned: boolean;
}

export interface NotaDetalle extends NotaDatos {
  id: number;
  created_at: string;
  updated_at: string;
  historial: EventoHistorial[];
}
