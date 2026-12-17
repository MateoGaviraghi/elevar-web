"use client";

/**
 * Lógica del checkout (carrito, validación, cupón, datos, participantes y pago), separada
 * del dibujo para que las variantes del prototipo (2026-11-06) usen exactamente la misma.
 */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Attendee, CartItem, CartValidateResult, MedioDePago } from "@/types";
import {
  getCart,
  clearCart,
  removeItem,
  setAttendees as persistAttendees,
  setCoupon as persistCoupon,
} from "@/lib/cart";
import { validateCart, checkout, simulatePayment, ApiError } from "@/lib/api";
import { PAIS_INICIAL, telefonoCompleto, telefonoValido, type Pais } from "@/lib/paises";
import { MEDIOS_MANUALES, STRIPE_ENABLED, WESTERN_UNION_LABEL, WESTERN_UNION_PCT, enDolaresCon, esManual } from "@/lib/pagos";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Pagos desde el exterior: Stripe, en dólares (KAN-42). La bandera vive en lib/pagos.ts.
export { STRIPE_ENABLED };

export function lineKey(courseId: number, sessionId: number | null) {
  return `${courseId}:${sessionId ?? "x"}`;
}

export type Buyer = { email: string; firstName: string; lastName: string; phone: string; cuit: string; company: string };

/** CUIT (revisión 2.0, en lugar del DNI): solo los números; son 11. */
export const limpiarCuit = (v: string) => v.replace(/\D/g, "");
const CUIT_RE = /^\d{11}$/;

export function useCheckout() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [validation, setValidation] = useState<CartValidateResult | null>(null);
  const [validationError, setValidationError] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [buyer, setBuyer] = useState<Buyer>({ email: "", firstName: "", lastName: "", phone: "", cuit: "", company: "" });
  // Revisión 2.0: «Necesito factura» abre el CUIT (opcional); «Yo también participo» hace que quien
  // compra sea el participante 1, así sus datos se cargan una sola vez.
  const [factura, setFactura] = useState(false);
  const [yoParticipo, setYoParticipo] = useState(true);
  const [pais, setPais] = useState<Pais>(PAIS_INICIAL);
  const [attendees, setAttendeesState] = useState<Record<string, Attendee[]>>({});
  const [method, setMethod] = useState<MedioDePago>("MERCADOPAGO");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [couponDraft, setCouponDraft] = useState("");
  // KAN-41: «Leí y acepto los términos y la política de privacidad». Sin marcar no se paga.
  const [acepta, setAcepta] = useState(false);

  useEffect(() => {
    // Reintento desde una orden rechazada: el medio de pago viene en el link (2026-11-24).
    const medio = new URLSearchParams(window.location.search).get("medio");
    if (medio === "STRIPE" && STRIPE_ENABLED) setMethod("STRIPE");
    else if (medio === "MERCADOPAGO") setMethod("MERCADOPAGO");
    else if (medio && esManual(medio) && MEDIOS_MANUALES.includes(medio)) setMethod(medio);
    const cart = getCart();
    setItems(cart.items);
    setCoupon(cart.coupon);
    setHydrated(true);
    setAttendeesState(
      Object.fromEntries(
        cart.items.map((i) => [lineKey(i.courseId, i.sessionId), fillAttendees(i.attendees, i.quantity)])
      )
    );
    if (cart.items.length > 0) revalidate(cart.items, cart.coupon);
  }, []);

  // Si el total no se puede calcular, se avisa: nunca un total gris para siempre.
  function revalidate(list: CartItem[], code: string | null) {
    setValidationError(false);
    validateCart(list, code)
      .then(setValidation)
      .catch(() => {
        setValidation(null);
        setValidationError(true);
      });
  }

  // Quita del carrito una línea que ya no se puede comprar y recalcula.
  function quitar(item: CartItem) {
    removeItem(item.courseId, item.sessionId);
    const rest = items.filter((i) => lineKey(i.courseId, i.sessionId) !== lineKey(item.courseId, item.sessionId));
    setItems(rest);
    if (rest.length > 0) revalidate(rest, coupon);
  }

  function aplicarCupon() {
    const code = couponDraft.trim().toUpperCase();
    if (!code) return;
    persistCoupon(code);
    setCoupon(code);
    revalidate(items, code);
  }

  function quitarCupon() {
    persistCoupon(null);
    setCoupon(null);
    setCouponDraft("");
    revalidate(items, null);
  }

  const validByKey = useMemo(() => {
    const m = new Map<string, CartValidateResult["items"][number]>();
    validation?.items.forEach((it) => m.set(lineKey(it.course_id, it.session_id), it));
    return m;
  }, [validation]);

  const total = validation?.total ?? null;
  // Western Union: 20 % sobre el subtotal en dólares, en lugar de la promoción de grupo (el servidor hace
  // la misma cuenta). Los demás medios en dólares usan el total con la promoción.
  const western = method === "WESTERNUNION" && validation?.subtotal_usd != null;
  const subUsd = validation?.subtotal_usd != null ? parseFloat(validation.subtotal_usd) : NaN;
  const descWu = Math.round(subUsd * WESTERN_UNION_PCT) / 100;
  const totalUsdWu = Number.isFinite(subUsd) ? (Math.round(subUsd * 100) - Math.round(descWu * 100)) / 100 : null;
  const isFreeOrder = total != null && parseFloat(total) === 0;
  // Líneas donde hay que cargar participantes: las de más de una inscripción, o todas si quien
  // compra no participa. Con «Yo también participo», el participante 1 es quien compra.
  const multiLines = yoParticipo ? items.filter((i) => i.quantity > 1) : items;
  const desde = yoParticipo ? 1 : 0;

  function set<K extends keyof Buyer>(k: K, v: string) {
    setBuyer((b) => ({ ...b, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  }

  function updateAttendee(key: string, index: number, patch: Partial<Attendee>) {
    setAttendeesState((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).map((a, i) => (i === index ? { ...a, ...patch } : a)),
    }));
    setErrors((e) => ({ ...e, [`att-${key}-${index}`]: "", [`attn-${key}-${index}`]: "" }));
  }

  /** Errores de un grupo de campos, sin tocar el estado (para avanzar de a una pregunta). */
  function erroresDe(campos: (keyof Buyer | "participantes")[]) {
    const e: Record<string, string> = {};
    if (campos.includes("firstName") && !buyer.firstName.trim()) e.firstName = "Ingresá tu nombre.";
    if (campos.includes("lastName") && !buyer.lastName.trim()) e.lastName = "Ingresá tu apellido.";
    if (campos.includes("email") && !EMAIL_RE.test(buyer.email.trim())) e.email = "Ingresá un correo válido.";
    // El teléfono es obligatorio: es el canal de contacto para pagos por fuera
    // de los medios automáticos (transferencia, factura a empresa).
    if (campos.includes("phone") && !telefonoValido(buyer.phone)) e.phone = "Ingresá un teléfono de contacto con código de área.";
    if (campos.includes("cuit") && factura && buyer.cuit.trim() && !CUIT_RE.test(limpiarCuit(buyer.cuit)))
      e.cuit = "El CUIT tiene 11 números.";
    if (campos.includes("participantes")) {
      multiLines.forEach((item) => {
        const key = lineKey(item.courseId, item.sessionId);
        (attendees[key] ?? []).forEach((a, i) => {
          if (i < desde) return;
          if (!a.name.trim()) e[`attn-${key}-${i}`] = "Ingresá nombre y apellido.";
          if (!EMAIL_RE.test(a.email.trim())) e[`att-${key}-${i}`] = "Correo inválido.";
        });
      });
    }
    return e;
  }

  function validar(campos: (keyof Buyer | "participantes")[]) {
    const e = erroresDe(campos);
    setErrors((prev) => ({ ...prev, ...e }));
    return Object.keys(e).length === 0;
  }

  const TODOS: (keyof Buyer | "participantes")[] = ["firstName", "lastName", "email", "phone", "cuit", "participantes"];
  const validarDatos = () => validar(TODOS);

  async function startPayment(): Promise<boolean> {
    if (!validarDatos()) return false;

    // Los participantes cargados acá también quedan en el carrito.
    const yo = { name: `${buyer.firstName.trim()} ${buyer.lastName.trim()}`.trim(), email: buyer.email.trim() };
    const itemsWithAttendees = items.map((item) => {
      const key = lineKey(item.courseId, item.sessionId);
      if (yoParticipo && item.quantity <= 1) return { ...item, attendees: undefined };
      const cargados = attendees[key] ?? [];
      const list = yoParticipo ? [yo, ...cargados.slice(1)] : cargados;
      persistAttendees(item.courseId, item.sessionId, list);
      return { ...item, attendees: list };
    });

    setProcessing(true);
    setPayError(null);
    try {
      const order = await checkout({
        buyer: {
          email: buyer.email.trim(),
          name: `${buyer.firstName.trim()} ${buyer.lastName.trim()}`.trim(),
          phone: telefonoCompleto(pais, buyer.phone),
          company: buyer.company.trim() || undefined,
          needsInvoice: factura,
          cuit: factura ? limpiarCuit(buyer.cuit) || undefined : undefined,
        },
        items: itemsWithAttendees,
        couponCode: coupon,
        paymentMethod: isFreeOrder ? "MERCADOPAGO" : method,
      });

      if (!isFreeOrder && esManual(method)) {
        // Transferencia o Western Union (tanda 3): no hay pasarela. La orden ya está hecha y su
        // página muestra los datos para pagar; el carrito se vacía acá.
        clearCart();
        router.push(`/orden/${order.order_public_id}`);
      } else if (isFreeOrder) {
        // Las inscripciones sin costo no pasan por la pasarela.
        await simulatePayment({ order_public_id: order.order_public_id, outcome: "approved" });
        clearCart();
        router.push(`/orden/${order.order_public_id}?status=success`);
      } else {
        // Checkout Pro de Mercado Pago o Checkout de Stripe: se redirige al proveedor. El carrito se limpia
        // al confirmarse el pago.
        router.push(order.init_point);
      }
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : "No pudimos iniciar el pago. Probá de nuevo.");
      setProcessing(false);
    }
    return true;
  }

  return {
    items,
    coupon,
    couponDraft,
    setCouponDraft,
    couponError: validation?.coupon_error ?? null,
    aplicarCupon,
    quitarCupon,
    validation,
    validationError,
    hydrated,
    validByKey,
    quitar,
    subtotal: validation?.subtotal ?? null,
    discounts: western
      ? [{ promoId: "western-union", code: "WU", label: WESTERN_UNION_LABEL, amount: descWu }]
      : validation?.discounts ?? [],
    total,
    totalUsd: western ? totalUsdWu?.toFixed(2) ?? null : validation?.total_usd ?? null,
    /** Total en dólares con la promoción de grupo (Stripe), para mostrarlo en las opciones. */
    totalUsdGrupo: validation?.total_usd ?? null,
    /** Total por Western Union, con el 20 %. */
    totalUsdWu: totalUsdWu != null ? totalUsdWu.toFixed(2) : null,
    subtotalUsd: validation?.subtotal_usd ?? null,
    // Con Stripe o Western Union todo se muestra en dólares: el pase, el resumen y el total.
    enDolares: enDolaresCon(method) && validation?.total_usd != null,
    isFreeOrder,
    blocked: !validation || !validation.valid,
    units: items.reduce((acc, i) => acc + i.quantity, 0),
    multiLines,
    desde,
    yoParticipo,
    setYoParticipo,
    factura,
    setFactura,
    buyer,
    set,
    pais,
    setPais,
    attendees,
    updateAttendee,
    method,
    setMethod,
    errors,
    erroresDe,
    validar,
    validarDatos,
    processing,
    payError,
    startPayment,
    acepta,
    setAcepta,
  };
}

export type Checkout = ReturnType<typeof useCheckout>;

function fillAttendees(attendees: Attendee[] | undefined, quantity: number): Attendee[] {
  const base = attendees ? [...attendees] : [];
  while (base.length < quantity) base.push({ name: "", email: "" });
  return base.slice(0, quantity);
}
