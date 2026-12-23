import type {
  Attendee,
  Category,
  Course,
  Currency,
  Order,
  OrderItem,
  Paginated,
  MedioDePago,
  Promo,
  CartItem,
  CartValidateResult,
  CheckoutResult,
  Lead,
  WebinarRegistration,
} from "@/types";
import { CATEGORIES, COURSES } from "@/lib/mock-catalog";
import {
  addLead,
  addWebinarRegistration,
  listCourses,
  listPromos,
} from "@/lib/content";
import { computePricing } from "@/lib/promos";
import { pegar, pegarOpt } from "@/lib/texto";
import { getStoredOrder, saveOrder, setOrderStatus } from "@/lib/orders-store";
import { arsToUsd } from "@/lib/formatters";
import { etiquetaDeFecha } from "@/lib/encuentros";
import { newId } from "@/lib/local-db";

// Mockup de Fase 0: el catálogo, las promociones y las órdenes son locales (sin
// backend). En el navegador leen la "base" de localStorage —así el panel de
// administración impacta en el sitio—; en el server usan los datos semilla.
// Las firmas quedan async para no tocar a quienes las consumen cuando llegue la API.

export class ApiError extends Error {
  code: string;
  status: number;
  fieldErrors: Record<string, string[]> | null;

  constructor(
    message: string,
    code: string,
    status: number,
    fieldErrors: Record<string, string[]> | null = null
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

const isSessionBased = (m: Course["modality"]) => m === "LIVE" || m === "WEBINAR";
const money = (n: number) => n.toFixed(2);

/** Un curso del catálogo por id (la página de la orden completa con esto las órdenes viejas). */
export async function courseById(id: number): Promise<Course | undefined> {
  return (await catalog()).find((c) => c.id === id);
}

/**
 * Catálogo de cursos. Desde la tanda 2 (2026-11-17) sale de la base del backend
 * (`GET /api/v1/courses/`, cargada con `importar_cursos` desde este mismo catálogo: mismos
 * ids, slugs y fechas). Sin `NEXT_PUBLIC_API_URL` (desarrollo sin backend) sigue usando
 * `lib/mock-catalog.ts` y, en el navegador, la base local del panel de demostración.
 */
async function catalog(): Promise<Course[]> {
  if (!API_URL) return (typeof window === "undefined" ? COURSES : listCourses()).map(alDia);
  return (await catalogoDelServidor()).map(alDia);
}

/** El catálogo cambia poco: se vuelve a pedir cada 5 minutos. */
const CATALOGO_TTL = 300;
let enMemoria: { at: number; cursos: Promise<Course[]> } | null = null;

function catalogoDelServidor(): Promise<Course[]> {
  // En el servidor cachea Next (`revalidate`); en el navegador, esta variable.
  if (typeof window === "undefined") return pedirCatalogo();
  if (!enMemoria || Date.now() - enMemoria.at > CATALOGO_TTL * 1000) {
    const cursos = pedirCatalogo().catch((err) => {
      enMemoria = null; // un error no queda guardado: el próximo pedido reintenta
      throw err;
    });
    enMemoria = { at: Date.now(), cursos };
  }
  return enMemoria.cursos;
}

/** Trae todas las páginas (de a 100, el máximo de la API). */
async function pedirCatalogo(): Promise<Course[]> {
  const cursos: Course[] = [];
  // Se pide página por página con el número, sin seguir el `next` de la API: ese link lo arma
  // el backend detrás del proxy de Railway y podría venir con http://.
  for (let pagina = 1, hayMas = true; hayMas; pagina++) {
    const url = `${API_URL}/api/v1/courses/?page_size=100&page=${pagina}`;
    let res: Response;
    try {
      res = await fetch(url, { next: { revalidate: CATALOGO_TTL } });
    } catch {
      throw new ApiError("No pudimos cargar los cursos. Revisá tu conexión.", "NETWORK", 0);
    }
    if (!res.ok) throw new ApiError("No pudimos cargar los cursos.", "SERVER_ERROR", res.status);
    const page = (await res.json()) as Paginated<Course & { position?: number }>;
    // La lista no trae `description`: la ficha usa los objetivos, como hacía el catálogo local.
    cursos.push(...page.results.map((c) => ({ ...c, description: c.description ?? c.objectives, is_published: true })));
    hayMas = page.next != null;
  }
  return cursos;
}

/** Estado de las fechas contra este momento, no contra cuando se cargó el catálogo: una
 * fecha que ya empezó pasa a FINISHED y su curso deja de ser destacado (los destacados
 * en vivo y webinars se eligen por fecha próxima). */
function alDia(c: Course): Course {
  const now = Date.now();
  let changed = false;
  const sessions = (c.sessions ?? []).map((s) => {
    if (s.status !== "SCHEDULED" || new Date(s.starts_at).getTime() >= now) return s;
    changed = true;
    return { ...s, status: "FINISHED" as const };
  });
  if (!changed) return c;
  const upcoming = sessions.some((s) => s.status === "SCHEDULED");
  return { ...c, sessions, is_featured: upcoming ? c.is_featured : false };
}

/** En vivo o webinar cuyas fechas ya pasaron todas: ya se dio y no se muestra en el sitio
 * (Agu, KAN-10, 2026-11-17: "no se para que quisieran ver cursos finalizados"). Vuelve solo
 * cuando se le carga una fecha nueva. El admin y las órdenes viejas lo siguen viendo. */
export function finalizado(c: Course): boolean {
  if (c.modality !== "LIVE" && c.modality !== "WEBINAR") return false;
  const sesiones = c.sessions ?? [];
  // Sin ninguna fecha cargada todavía no es "ya realizado": se sigue mostrando.
  return sesiones.length > 0 && !sesiones.some((s) => s.status === "SCHEDULED");
}

function promos(): Promo[] {
  return listPromos();
}

// ── Catálogo ──────────────────────────────────────────────────────────────────

export async function getCategories(): Promise<Category[]> {
  return CATEGORIES;
}

export async function getCourses(params?: {
  modality?: string;
  category?: string;
  q?: string;
  featured?: boolean;
  page?: number;
  /** También los en vivo y webinars que ya se dieron: solo para encontrar su página, nunca para listarlos. */
  finalizados?: boolean;
}): Promise<Paginated<Course>> {
  let list = (await catalog()).filter((c) => c.is_published !== false && (params?.finalizados || !finalizado(c)));
  if (params?.modality) list = list.filter((c) => c.modality === params.modality);
  if (params?.category) list = list.filter((c) => c.category?.slug === params.category);
  if (params?.featured !== undefined) list = list.filter((c) => c.is_featured === params.featured);
  if (params?.q) {
    const q = params.q.toLowerCase();
    list = list.filter(
      (c) => c.title.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }
  return { count: list.length, next: null, previous: null, results: list.map(paraMostrar) };
}

export async function getCourse(slug: string): Promise<Course> {
  const course = (await catalog()).find((c) => c.slug === slug);
  if (!course) throw new ApiError("Curso no encontrado.", "NOT_FOUND", 404);
  return paraMostrar(course);
}

/** Textos del curso listos para mostrar, sin frases partidas en una palabra de enlace
 * (lib/texto.ts). Va a la salida, después de filtrar: la búsqueda y los slugs usan el texto
 * original. Los buscadores sobre cursos ya entregados comparan con `sinDuros()`. */
function paraMostrar(c: Course): Course {
  return {
    ...c,
    title: pegar(c.title),
    summary: pegar(c.summary),
    description: pegarOpt(c.description),
    lead: pegarOpt(c.lead),
    objectives: pegarOpt(c.objectives),
    syllabus: c.syllabus?.map(pegar),
    instructor: c.instructor ? { ...c.instructor, role: pegar(c.instructor.role) } : c.instructor,
  };
}

// ── Promociones ───────────────────────────────────────────────────────────────

export async function getPromos(params?: { featured?: boolean }): Promise<Promo[]> {
  const now = new Date();
  return promos().filter((p) => {
    if (!p.active) return false;
    if (p.startsAt && new Date(p.startsAt) > now) return false;
    if (p.endsAt && new Date(p.endsAt) < now) return false;
    if (params?.featured !== undefined && p.featured !== params.featured) return false;
    return true;
  });
}

// ── Carrito / checkout ────────────────────────────────────────────────────────

export async function validateCart(
  items: CartItem[],
  couponCode?: string | null
): Promise<CartValidateResult> {
  const list = await catalog();
  const resultItems: CartValidateResult["items"] = [];

  // Una línea que ya no se puede comprar (curso borrado del catálogo, fecha que cambió o
  // pasó, sin cupo) no hace fallar todo el carrito: queda marcada y no suma al total
  // (2026-11-04: un CV45 viejo en el carrito dejaba el checkout cargando para siempre).
  const unavailable = (item: CartItem, reason: string) =>
    resultItems.push({
      course_id: item.courseId,
      session_id: item.sessionId,
      title: item.titleSnapshot,
      unit_price: item.unitPrice,
      quantity: item.quantity,
      line_total: money(0),
      available: false,
      seats_available: null,
      unavailable_reason: reason,
    });

  items.forEach((item) => {
    const course = list.find((c) => c.id === item.courseId);
    if (!course) return unavailable(item, "Este curso ya no está disponible.");

    let session = null;
    if (isSessionBased(course.modality)) {
      session = (course.sessions ?? []).find((s) => s.id === item.sessionId) ?? null;
      if (!session) return unavailable(item, "Esta fecha ya no está disponible.");
    }

    let available = true;
    let reason: string | undefined;
    // Tope total del curso (D-012): suma todas sus fechas.
    if (course.capacity != null && (course.seats_available ?? 0) < item.quantity) {
      available = false;
      reason = (course.seats_available ?? 0) <= 0 ? "Este curso está agotado." : "No quedan vacantes suficientes.";
    } else if (session) {
      if (session.status !== "SCHEDULED") {
        available = false;
        reason = "Esta fecha ya pasó.";
      }
      // Con cupo limitado, la cantidad pedida no puede superar las vacantes.
      else if (session.capacity != null && (session.seats_available ?? 0) < item.quantity) {
        available = false;
        reason = "No quedan vacantes suficientes.";
      }
    }

    const lineTotal = parseFloat(course.price) * item.quantity;

    resultItems.push({
      course_id: course.id,
      session_id: session?.id ?? null,
      title: course.title,
      unit_price: course.price,
      quantity: item.quantity,
      line_total: money(lineTotal),
      available,
      seats_available: session?.seats_available ?? null,
      ...(reason ? { unavailable_reason: reason } : {}),
    });
  });

  // El total sale solo de las líneas que se pueden comprar.
  const buyable = items.filter((_, i) => resultItems[i]?.available);
  const pricing = computePricing({ items: buyable, promos: promos(), couponCode });

  // Stripe cobra en dólares con el precio en dólares de cada curso (el servidor hace la
  // misma cuenta). Si a alguno le falta, no hay total en dólares y Stripe no se ofrece.
  const usd = buyable.map((item) => {
    const c = list.find((x) => x.id === item.courseId);
    const v = c?.price_usd ? parseFloat(c.price_usd) : NaN;
    return Number.isFinite(v) && v > 0 ? { ...item, unitPrice: v.toFixed(2) } : null;
  });
  const usdOk = buyable.length > 0 && usd.every(Boolean);
  const pricingUsd = usdOk
    ? computePricing({ items: usd as CartItem[], promos: promos(), couponCode })
    : null;

  return {
    valid: resultItems.every((it) => it.available),
    items: resultItems,
    subtotal: money(pricing.subtotal),
    discounts: pricing.discounts,
    discount_total: money(pricing.discountTotal),
    total: money(pricing.total),
    total_usd: pricingUsd ? money(pricingUsd.total) : null,
    subtotal_usd: pricingUsd ? money(pricingUsd.subtotal) : null,
    coupon_error: pricing.couponError,
  };
}

export interface CheckoutPayload {
  buyer: {
    email: string;
    name: string;
    phone?: string;
    company?: string;
    /** «Necesito factura» (revisión 2.0); el CUIT es opcional. El DNI ya no se pide. */
    needsInvoice?: boolean;
    cuit?: string;
  };
  items: CartItem[];
  couponCode?: string | null;
  paymentMethod: MedioDePago;
}

export async function checkout(payload: CheckoutPayload): Promise<CheckoutResult> {
  const list = await catalog();
  const orderItems: OrderItem[] = [];

  payload.items.forEach((item, i) => {
    const course = list.find((c) => c.id === item.courseId);
    if (!course) {
      throw new ApiError("Hay un curso inválido en el carrito.", "VALIDATION_ERROR", 400, {
        [`items.${i}.course_id`]: ["Curso no encontrado."],
      });
    }
    if (isSessionBased(course.modality) && item.sessionId == null) {
      throw new ApiError("Falta elegir una fecha/sesión.", "VALIDATION_ERROR", 400, {
        [`items.${i}.session_id`]: ["Elegí una fecha/sesión."],
      });
    }
    const session = course.sessions.find((s) => s.id === item.sessionId) ?? null;
    orderItems.push({
      course_id: course.id,
      title_snapshot: course.title,
      unit_price: course.price,
      quantity: item.quantity,
      session_label: session ? etiquetaDeFecha(session) : (item.sessionLabel ?? null),
      attendees: normalizeAttendees(item.attendees, item.quantity),
      code: course.code,
      modality: course.modality,
      starts_at: session?.starts_at ?? null,
      ends_at: session?.ends_at ?? null,
      meetings: session?.meetings ?? [],
    });
  });

  const pricing = computePricing({
    items: payload.items,
    promos: promos(),
    couponCode: payload.couponCode,
  });

  // Tanda 4 (2026-11-17): con `NEXT_PUBLIC_API_URL` la orden se crea en el backend, que
  // fija precios y descuento, guarda la orden y crea el cobro de Mercado Pago (Checkout Pro).
  // Sin la variable (desarrollo sin backend) sigue el flujo local con el pago simulado.
  if (API_URL) {
    const data = await postCompra("/api/v1/checkout/", {
      buyer: {
        email: payload.buyer.email,
        name: payload.buyer.name,
        phone: payload.buyer.phone ?? "",
        company: payload.buyer.company ?? "",
        needs_invoice: Boolean(payload.buyer.needsInvoice),
        cuit: payload.buyer.needsInvoice ? payload.buyer.cuit ?? "" : "",
      },
      items: payload.items.map((i) => ({
        course_id: i.courseId,
        session_id: i.sessionId,
        quantity: i.quantity,
        attendees: normalizeAttendees(i.attendees, i.quantity) ?? [],
      })),
      payment_method: payload.paymentMethod,
    });
    // Copia en el navegador del comprador: guarda lo que la API pública no devuelve
    // (CUIT, empresa, participantes) para mostrarlo en el pase de su orden.
    saveOrder({
      public_id: data.order_public_id,
      status: "PENDING",
      buyer_email: payload.buyer.email,
      buyer_name: payload.buyer.name,
      buyer_phone: payload.buyer.phone,
      buyer_company: payload.buyer.company,
      buyer_cuit: payload.buyer.needsInvoice ? payload.buyer.cuit || undefined : undefined,
      subtotal: data.subtotal,
      discount_total: data.discount_total,
      // En dólares el descuento del navegador está en pesos: la página de la orden usa el del servidor.
      discounts: data.currency === "USD" ? undefined : pricing.discounts,
      coupon_code: null,
      total: data.total,
      currency: data.currency,
      payment_method: data.payment_method,
      total_usd: data.currency === "USD" ? data.total : null,
      created_at: new Date().toISOString(),
      paid_at: null,
      items: orderItems,
    });
    return {
      order_public_id: data.order_public_id,
      init_point: data.init_point,
      mp_preference_id: data.mp_preference_id,
      subtotal: data.subtotal,
      discount_total: data.discount_total,
      total: data.total,
      currency: data.currency,
      payment_method: data.payment_method,
    };
  }

  const publicId = newId("ord").replace("ord-", "");
  const currency: Currency = payload.paymentMethod === "STRIPE" ? "USD" : "ARS";

  const order: Order = {
    public_id: publicId,
    status: "PENDING",
    buyer_email: payload.buyer.email,
    buyer_name: payload.buyer.name,
    buyer_phone: payload.buyer.phone,
    buyer_company: payload.buyer.company,
    buyer_cuit: payload.buyer.needsInvoice ? payload.buyer.cuit || undefined : undefined,
    subtotal: money(pricing.subtotal),
    discount_total: money(pricing.discountTotal),
    discounts: pricing.discounts,
    coupon_code: pricing.appliedCoupon?.code ?? null,
    total: money(pricing.total),
    currency: "ARS",
    payment_method: payload.paymentMethod,
    total_usd: currency === "USD" ? arsToUsd(pricing.total).toFixed(2) : null,
    created_at: new Date().toISOString(),
    paid_at: null,
    items: orderItems,
  };
  saveOrder(order);

  // Todo comprador queda registrado como contacto (lo consulta el panel de demostración).
  addLead({
    name: payload.buyer.name,
    email: payload.buyer.email,
    phone: payload.buyer.phone,
    company: payload.buyer.company,
    subject: `Compra ${publicId.slice(0, 8).toUpperCase()}`,
    message: orderItems.map((i) => `${i.quantity}× ${i.title_snapshot}`).join(" · "),
    source: "COMPRA",
  });

  // Sin backend: pantallas de pago simulado propias.
  const initPoint =
    payload.paymentMethod === "STRIPE" ? `/pago-stripe/${publicId}` : `/pago-mp/${publicId}`;

  return {
    order_public_id: publicId,
    init_point: initPoint,
    mp_preference_id: `MOCK-${publicId}`,
    subtotal: order.subtotal,
    discount_total: order.discount_total,
    total: order.total,
    currency,
    payment_method: payload.paymentMethod,
  };
}

/** Respuesta del backend al crear la orden. */
interface CompraCreada {
  order_public_id: string;
  init_point: string;
  mp_preference_id: string;
  subtotal: string;
  discount_total: string;
  total: string;
  currency: Currency;
  payment_method: MedioDePago;
}

/** POST de compra al backend. Si falla, tira ApiError con un mensaje para mostrar. */
async function postCompra(path: string, body: unknown): Promise<CompraCreada> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No pudimos conectar para iniciar el pago. Revisá tu conexión y probá de nuevo.", "NETWORK", 0);
  }
  if (res.ok) return (await res.json()) as CompraCreada;
  const data = (await res.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; field_errors?: Record<string, string[]> } }
    | null;
  const err = data?.error;
  if (res.status === 409) {
    throw new ApiError("No quedan cupos suficientes para esa fecha. Revisá tu carrito.", "NO_SEATS", 409);
  }
  if (res.status === 429) {
    throw new ApiError("Hiciste varios intentos seguidos. Probá de nuevo en unos minutos.", "RATE_LIMITED", 429);
  }
  if (res.status === 422 || res.status === 400) {
    throw new ApiError(
      err?.message ?? "Revisá los datos y el carrito.",
      err?.code ?? "VALIDATION_ERROR",
      res.status,
      err?.field_errors ?? null
    );
  }
  throw new ApiError("No pudimos iniciar el pago con Mercado Pago. Probá de nuevo en unos minutos.", "MP_ERROR", res.status);
}

function normalizeAttendees(
  attendees: Attendee[] | undefined,
  quantity: number
): Attendee[] | undefined {
  if (!attendees || attendees.length === 0) return undefined;
  return attendees
    .slice(0, quantity)
    .filter((a) => a.email.trim() || a.name.trim())
    .map((a) => ({ name: a.name.trim(), email: a.email.trim() }));
}

/** Pago simulado (desarrollo sin backend, o backend local sin clave de Mercado Pago). */
export async function simulatePayment(payload: {
  order_public_id: string;
  outcome: "approved" | "rejected" | "pending";
}): Promise<{ status: string; order_public_id: string; order_status: Order["status"] }> {
  const map = {
    approved: "PAID",
    rejected: "FAILED",
    pending: "PENDING",
  } as const;
  const status = map[payload.outcome] as Order["status"];
  if (API_URL && payload.outcome !== "pending") {
    // Solo responde si el backend está en modo simulado (nunca en producción).
    const res = await fetch(`${API_URL}/api/v1/checkout/simulate/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_public_id: payload.order_public_id, outcome: payload.outcome }),
    }).catch(() => null);
    if (!res?.ok) throw new ApiError("No pudimos simular el pago.", "SIMULATE_ERROR", res?.status ?? 0);
  }
  setOrderStatus(
    payload.order_public_id,
    status,
    payload.outcome === "approved" ? new Date().toISOString() : null
  );
  return {
    status: payload.outcome,
    order_public_id: payload.order_public_id,
    order_status: status,
  };
}

/**
 * Al volver del pago: con `payment_id` (Mercado Pago) o `session_id` (Stripe, KAN-42). El
 * backend consulta el pago en el medio de pago, comprueba que sea de esta orden y del mismo
 * monto, y la deja con ese estado. Devuelve el estado de la orden, o null si no se pudo.
 */
export async function confirmarPago(
  publicId: string,
  ids: { payment_id: string } | { session_id: string }
): Promise<Order["status"] | null> {
  if (!API_URL) return null;
  const res = await fetch(`${API_URL}/api/v1/orders/${encodeURIComponent(publicId)}/confirm/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ids),
  }).catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json()) as { status: Order["status"]; paid_at: string | null };
  setOrderStatus(publicId, data.status, data.paid_at);
  return data.status;
}

/** Orden tal como la devuelve el backend (sin DNI, teléfono ni empresa a propósito). */
interface OrdenDelServidor {
  public_id: string;
  status: Order["status"];
  buyer_email: string;
  buyer_name: string;
  subtotal: string;
  discount_total: string;
  discount_label: string;
  total: string;
  currency: Currency;
  payment_method: MedioDePago;
  created_at: string;
  paid_at: string | null;
  refunded_at?: string | null;
  instrucciones?: Order["instrucciones"];
  items: {
    course_id: number;
    code: string;
    modality: Course["modality"];
    session_id: number | null;
    starts_at: string | null;
    ends_at: string | null;
    meetings?: { starts_at: string; ends_at: string }[];
    title_snapshot: string;
    unit_price: string;
    quantity: number;
  }[];
}

/**
 * La orden: el estado y los montos los dice el backend; la copia del navegador del
 * comprador agrega lo que la API no devuelve (DNI, empresa, participantes, descuentos).
 * Las órdenes anteriores a la tanda 4 existen solo en el navegador.
 */
export async function getOrder(publicId: string): Promise<Order> {
  const local = getStoredOrder(publicId);
  const esUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId);
  if (API_URL && esUuid) {
    const res = await fetch(`${API_URL}/api/v1/orders/${publicId}/`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const s = (await res.json()) as OrdenDelServidor;
      const items: OrderItem[] = s.items.map((it, i) => ({
        course_id: it.course_id,
        session_id: it.session_id,
        title_snapshot: it.title_snapshot,
        unit_price: it.unit_price,
        quantity: it.quantity,
        code: it.code,
        modality: it.modality,
        starts_at: it.starts_at,
        ends_at: it.ends_at,
        meetings: it.meetings ?? [],
        session_label: local?.items[i]?.session_label ?? null,
        attendees: local?.items[i]?.attendees,
      }));
      const order: Order = {
        ...(local ?? {}),
        public_id: s.public_id,
        status: s.status,
        buyer_email: s.buyer_email,
        buyer_name: s.buyer_name,
        subtotal: s.subtotal,
        discount_total: s.discount_total,
        discounts:
          local?.discounts ??
          (Number(s.discount_total) > 0
            ? [{ promoId: "servidor", code: "GRUPO", label: s.discount_label, amount: Number(s.discount_total) }]
            : []),
        total: s.total,
        currency: s.currency,
        payment_method: s.payment_method,
        total_usd: null,
        created_at: s.created_at,
        paid_at: s.paid_at,
        refunded_at: s.refunded_at ?? null,
        instrucciones: s.instrucciones ?? null,
        items,
      };
      if (local) saveOrder(order);
      return order;
    }
    if (res && res.status !== 404) throw new ApiError("No pudimos cargar la orden.", "SERVER_ERROR", res.status);
  }
  if (!local) throw new ApiError("Orden no encontrada.", "NOT_FOUND", 404);
  return local;
}


// ── Leads / webinars ──────────────────────────────────────────────────────────

export async function registerWebinar(payload: {
  course_id: number;
  course_title: string;
  session_id: number | null;
  session_label: string | null;
  name: string;
  email: string;
  phone?: string;
  company?: string;
}): Promise<{ registered: boolean; registration: WebinarRegistration; message: string }> {
  // Tanda 3 (2026-11-17): la inscripción se guarda en el backend, que además crea la consulta
  // de origen WEBINAR y le avisa a ELEVAR. Sin `NEXT_PUBLIC_API_URL` queda solo en el navegador.
  if (API_URL) {
    if (payload.session_id == null) throw new ApiError("Elegí un encuentro.", "VALIDATION_ERROR", 400);
    await postWebinar(payload.session_id, {
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      company: payload.company,
    });
  }
  // Copia en el navegador para el panel de demostración (Fase 0).
  const registration = addWebinarRegistration(payload);
  addLead({
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    company: payload.company,
    subject: `Webinar: ${payload.course_title}`,
    message: payload.session_label ?? "",
    source: "WEBINAR",
  });
  return {
    registered: true,
    registration,
    message: "Inscripción registrada. Te mandamos un mail de confirmación.",
  };
}

/** Manda la inscripción al servidor. Si falla, tira ApiError con el mensaje para mostrar. */
async function postWebinar(sessionId: number, body: Record<string, string | undefined>): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/webinars/${sessionId}/register/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No pudimos registrar tu inscripción. Probá de nuevo en unos minutos.", "NETWORK", 0);
  }
  if (res.ok) return;
  if (res.status === 409) {
    throw new ApiError(
      "Ya estás inscripto a este webinar con este correo. Si no te llegó el mail, revisá la carpeta de correo no deseado o escribinos por WhatsApp.",
      "ALREADY_REGISTERED",
      409
    );
  }
  if (res.status === 429) {
    throw new ApiError("Hiciste varios intentos seguidos. Probá de nuevo en unos minutos.", "RATE_LIMITED", 429);
  }
  const data = (await res.json().catch(() => null)) as
    | { error?: { field_errors?: Record<string, string[]> } }
    | null;
  // El backend contesta 422 tanto a un dato inválido (con `field_errors`) como a una fecha
  // que ya no admite inscripciones (sin `field_errors`).
  if (res.status === 422 && data?.error?.field_errors) {
    throw new ApiError("Revisá tu nombre y tu correo.", "VALIDATION_ERROR", 422, data.error.field_errors);
  }
  if (res.status === 422) {
    throw new ApiError("Este encuentro ya no admite inscripciones.", "VALIDATION_ERROR", 422);
  }
  throw new ApiError(
    "No pudimos registrar tu inscripción. Probá de nuevo en unos minutos.",
    "SERVER_ERROR",
    res.status,
    data?.error?.field_errors ?? null
  );
}

/**
 * Servidor de ELEVAR (KAN-34, 2026-11-06): Django en Railway, cuenta de la clienta.
 * Las consultas y las altas a la comunidad se guardan ahí y le llega un mail a ELEVAR.
 * Sin `NEXT_PUBLIC_API_URL` (desarrollo sin servidor) se siguen guardando solo en el navegador.
 */
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** Manda un contacto al servidor. Si falla, tira ApiError con un mensaje para mostrar. */
async function postLead(body: Record<string, string | undefined>): Promise<Record<string, unknown> | null> {
  if (!API_URL) return null;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/leads/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // El formulario de contacto pasa a WhatsApp enseguida: el guardado sigue aunque se cierre la página.
      keepalive: true,
    });
  } catch {
    throw new ApiError("No pudimos enviar tus datos. Revisá tu conexión e intentá de nuevo.", "NETWORK", 0);
  }
  if (res.ok) return (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.status === 429) {
    throw new ApiError("Hiciste varios envíos seguidos. Probá de nuevo en unos minutos.", "RATE_LIMITED", 429);
  }
  const data = (await res.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; field_errors?: Record<string, string[]> } }
    | null;
  const err = data?.error;
  throw new ApiError(
    err?.message && res.status < 500 ? err.message : "No pudimos enviar tus datos. Intentá de nuevo en unos minutos.",
    err?.code ?? "SERVER_ERROR",
    res.status,
    err?.field_errors ?? null
  );
}

export async function createLead(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
  company?: string;
  phone?: string;
}): Promise<{ submitted: boolean; lead: Lead; message: string }> {
  await postLead({ ...payload, source: "CONTACTO" });
  // Copia en el navegador para el panel de demostración (Fase 0).
  const lead = addLead({ ...payload, source: "CONTACTO" });
  return { submitted: true, lead, message: "Consulta enviada." };
}

/**
 * Botón de arrepentimiento (KAN-41, Res. 424/2020): sin registro. El servidor devuelve el código
 * del pedido y se lo manda por mail a la persona. Sin servidor (desarrollo) no hay código.
 */
export async function pedirArrepentimiento(payload: {
  name: string;
  email: string;
  orden?: string;
  motivo?: string;
}): Promise<{ codigo: string | null }> {
  const orden = payload.orden?.trim().replace(/^#/, "").toUpperCase();
  const data = await postLead({
    name: payload.name,
    email: payload.email,
    subject: orden ? `Orden #${orden}` : "Sin número de orden",
    message: payload.motivo?.trim() || undefined,
    source: "ARREPENTIMIENTO",
  });
  const codigo = data && typeof data.codigo === "string" ? data.codigo : null;
  return { codigo };
}

export async function joinCommunity(payload: {
  name: string;
  email: string;
  phone: string;
}): Promise<{ joined: boolean }> {
  await postLead({ ...payload, source: "COMUNIDAD" });
  addLead({ ...payload, subject: "Comunidad de WhatsApp", source: "COMUNIDAD" });
  return { joined: true };
}
