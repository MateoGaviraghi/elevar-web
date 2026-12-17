export type Modality = "ASYNC" | "LIVE" | "WEBINAR" | "EBOOK";

export type SessionStatus = "SCHEDULED" | "CANCELLED" | "FINISHED";

export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "FULFILLED";

/** Medios de pago contemplados en el alcance (PayPal queda sujeto a definición). */
/** Medios de pago del sitio: Mercado Pago (pesos) y Stripe (dólares, desde el exterior; KAN-42). */
/** MANUAL: venta cobrada fuera del sitio y cargada desde el panel (2026-11-27); el sitio solo la muestra. */
/** TRANSFER y WESTERNUNION (tanda 3, 2026-12-17): pagos manuales, la orden espera el comprobante. */
export type MedioDePago = "MERCADOPAGO" | "STRIPE" | "TRANSFER" | "WESTERNUNION" | "MANUAL";
/** Nombre viejo, con PayPal: solo lo usa components/admin/order-status.ts (de Justo, sin uso en el
 *  sitio). Se borra cuando él actualice ese archivo; el sitio usa MedioDePago. */
export type PaymentMethod = "MERCADOPAGO" | "PAYPAL" | "TRANSFER";

export type Currency = "ARS" | "USD";

export interface Category {
  id: number;
  name: string;
  slug: string;
}

/** Un encuentro de una fecha en vivo (D-013): una edición puede dictarse en varios días. */
export interface Meeting {
  starts_at: string;
  ends_at: string;
}

export interface CourseSession {
  id: number;
  starts_at: string;
  ends_at: string;
  timezone: string;
  capacity: number | null;
  seats_available: number | null;
  status: SessionStatus;
  /** Vacío o ausente: un solo día. Con dos o más, la fecha va del primero al último. */
  meetings?: Meeting[];
}

export interface Course {
  id: number;
  code: string;
  title: string;
  slug: string;
  summary: string;
  category: Category;
  modality: Modality;
  price: string;
  currency: string;
  cover_image: string | null;
  level: string;
  duration_hours: number | null;
  instructor_names: string;
  badge: string | null;
  is_featured: boolean;
  sessions: CourseSession[];
  /** Tope total de lugares del curso, sumando todas sus fechas (panel, D-012); null o ausente = sin tope. */
  capacity?: number | null;
  /** Lo que queda de ese tope; null o ausente = sin tope. */
  seats_available?: number | null;
  description?: string;
  /** Publicado/oculto en el sitio público (se administra desde el panel). */
  is_published?: boolean;
  /** Campos de la ficha (tarjeta KAN-10). Datos reales: lib/data/cursos-elevar.json. */
  /** Bajada corta que escribe ELEVAR desde el admin; si falta, la ficha arma un resumen con los datos. */
  lead?: string | null;
  /** "Objetivos": un párrafo. */
  objectives?: string;
  /** "Temario": un punto por línea; los que empiezan con "MÓDULO" son módulos. */
  syllabus?: string[];
  /** Disertante con su cargo, tal como lo publica ELEVAR. */
  instructor?: { name: string; role: string } | null;
  /** Precio para otros países, en dólares. */
  price_usd?: string | null;
  /** PDF propio subido desde el admin; si no hay, se usa la ficha para imprimir. */
  pdf_url?: string | null;
  /** Mes y año del código de los cursos en vivo ("NOV/27"). */
  code_suffix?: string | null;
  /** Contenido propio del curso (panel, D-014). null o ausente = el texto de su modalidad. */
  includes?: string[] | null;
  /** `tiers` vacío = el curso no da certificado. */
  certificate?: { intro: string; tiers: { name: string; rule: string }[] } | null;
  payment?: { region: string; methods: string[] }[] | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ── Promociones y descuentos ──────────────────────────────────────────────────

export type PromoKind = "PERCENT" | "AMOUNT";

/**
 * AUTO  → se aplica sola cuando se cumplen las condiciones.
 * COUPON→ requiere que el usuario ingrese el código.
 */
export type PromoTrigger = "AUTO" | "COUPON";

export type PromoScope = "ALL" | "MODALITY" | "COURSE" | "CATEGORY";

export interface Promo {
  id: string;
  code: string;
  title: string;
  description: string;
  kind: PromoKind;
  /** Porcentaje (0-100) o monto fijo en ARS según `kind`. */
  value: number;
  trigger: PromoTrigger;
  scope: PromoScope;
  modality?: Modality | null;
  categorySlug?: string | null;
  courseIds?: number[];
  /** Cantidad mínima de unidades alcanzadas por la promo. */
  minQuantity?: number | null;
  /** Subtotal mínimo alcanzado por la promo (ARS). */
  minAmount?: number | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  /** Se destaca en la vista pública de promociones. */
  featured: boolean;
}

export interface DiscountLine {
  promoId: string;
  code: string;
  label: string;
  /** Monto descontado en ARS, positivo. */
  amount: number;
}

export interface PricingResult {
  subtotal: number;
  discounts: DiscountLine[];
  discountTotal: number;
  total: number;
}

// ── Carrito ───────────────────────────────────────────────────────────────────

/** Participante de una unidad comprada (una unidad = un asistente). */
export interface Attendee {
  name: string;
  email: string;
}

export interface CartItem {
  courseId: number;
  sessionId: number | null;
  titleSnapshot: string;
  unitPrice: string;
  currency: string;
  modality: Modality;
  coverImage?: string | null;
  code?: string;
  /** Etiqueta legible de la fecha elegida (cursos en vivo), p.ej. "17/06/2026, 15:25". */
  sessionLabel?: string;
  /** Unidades del mismo curso/fecha. */
  quantity: number;
  /** Datos de cada asistente cuando se compra más de una unidad. */
  attendees?: Attendee[];
}

// ── Validación / checkout ─────────────────────────────────────────────────────

export interface CartValidateItem {
  course_id: number;
  session_id: number | null;
  title: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  available: boolean;
  seats_available: number | null;
  /** Por qué no se puede comprar (curso que ya no existe, fecha pasada, sin cupo). */
  unavailable_reason?: string;
}

export interface CartValidateResult {
  valid: boolean;
  items: CartValidateItem[];
  subtotal: string;
  discounts: DiscountLine[];
  discount_total: string;
  total: string;
  /** Total en dólares para pagar con Stripe (precio en dólares de cada curso, mismo descuento).
   *  null si algún curso del carrito no tiene precio en dólares. */
  total_usd: string | null;
  /** Subtotal en dólares (antes del descuento), con la misma regla que total_usd. */
  subtotal_usd: string | null;
  /** Código de cupón inválido/no aplicable, si se envió uno. */
  coupon_error: string | null;
}

export interface CheckoutResult {
  order_public_id: string;
  init_point: string;
  mp_preference_id: string;
  subtotal: string;
  discount_total: string;
  total: string;
  currency: Currency;
  payment_method: MedioDePago;
}

export interface OrderItem {
  course_id?: number;
  /** Sesión del curso en vivo o webinar; para rearmar el carrito al reintentar un pago. */
  session_id?: number | null;
  title_snapshot: string;
  unit_price: string;
  quantity: number;
  session_label?: string | null;
  attendees?: Attendee[];
  /** Para la página de la orden (pase impreso y calendario). Órdenes viejas no los traen. */
  code?: string;
  modality?: Modality;
  starts_at?: string | null;
  ends_at?: string | null;
  /** Encuentros de la fecha (D-013); vacío = un solo día. */
  meetings?: Meeting[];
}

export interface Order {
  public_id: string;
  status: OrderStatus;
  buyer_email: string;
  buyer_name: string;
  buyer_phone?: string;
  buyer_company?: string;
  /** DNI o documento del comprador (obligatorio desde 2026-11-11). */
  buyer_dni?: string;
  /** CUIT para la factura (revisión 2.0): solo si pidió factura y lo cargó. Reemplaza al DNI. */
  buyer_cuit?: string;
  subtotal: string;
  discount_total: string;
  discounts?: DiscountLine[];
  coupon_code?: string | null;
  total: string;
  currency: Currency;
  payment_method: MedioDePago;
  /** Total en USD cuando se paga por PayPal. */
  total_usd?: string | null;
  created_at: string;
  paid_at: string | null;
  /** Devolución total avisada por Mercado Pago o Stripe (2026-11-25); el estado sigue PAID. */
  refunded_at?: string | null;
  /** Pago manual pendiente (tanda 3): los datos de la cuenta de ELEVAR. Solo los da el backend. */
  instrucciones?: InstruccionesDePago | null;
  items: OrderItem[];
}

export interface InstruccionesDePago {
  medio: MedioDePago;
  datos: { label: string; value: string }[];
  /** «Orden #XXXXXXXX»: lo que conviene poner como concepto o referencia del pago. */
  referencia: string;
  /** Adónde se manda el comprobante (info@). */
  comprobante_a: string;
}

// ── Contactos / leads / webinars ──────────────────────────────────────────────

export type LeadSource = "CONTACTO" | "WEBINAR" | "COMPRA" | "COMUNIDAD";

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  subject?: string;
  message?: string;
  source: LeadSource;
  created_at: string;
}

export interface WebinarRegistration {
  id: string;
  course_id: number;
  course_title: string;
  session_id: number | null;
  session_label: string | null;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  created_at: string;
}

// ── Blog ──────────────────────────────────────────────────────────────────────

export interface AdminSession {
  username: string;
  name: string;
  logged_at: string;
}
