/**
 * Pagos desde el exterior con Stripe, en dólares (KAN-42, 2026-11-19). PayPal se dejó de lado.
 * Se muestra solo con NEXT_PUBLIC_STRIPE_ENABLED=true: hasta que el servidor tenga la clave de
 * Stripe, la opción no aparece en el checkout, ni en las fichas, ni en la política de privacidad.
 */
export const STRIPE_ENABLED = process.env.NEXT_PUBLIC_STRIPE_ENABLED === "true";

/**
 * Pagos manuales (revisión 2.0, tanda 3, 2026-12-17): transferencia (pesos) y Western Union (dólares,
 * con 20 % menos). PayPal no (Mateo, 2026-11-19 y 2026-12-17). La orden queda pendiente con los datos de la cuenta de ELEVAR, que da
 * el backend; ELEVAR confirma el pago desde el panel. Se muestran solo los que nombra
 * NEXT_PUBLIC_PAGOS_MANUALES (por ejemplo «TRANSFER,WESTERNUNION»), y el backend además rechaza
 * el que no tiene sus datos cargados. Sin la variable no aparece ninguno.
 */
export type MedioManual = "TRANSFER" | "WESTERNUNION";
const LISTA = (process.env.NEXT_PUBLIC_PAGOS_MANUALES ?? "").split(",").map((m) => m.trim());
export const MEDIOS_MANUALES: MedioManual[] = (["TRANSFER", "WESTERNUNION"] as const).filter((m) =>
  LISTA.includes(m)
);
export const esManual = (m: string): m is MedioManual => m === "TRANSFER" || m === "WESTERNUNION";
/** Los que cobran en dólares, con el precio en dólares de cada curso. */
export const enDolaresCon = (m: string) => m === "STRIPE" || m === "WESTERNUNION";
/** Western Union: 20 % sobre el precio en dólares, en lugar de la promoción de grupo (no se suman). */
export const WESTERN_UNION_PCT = 20;
export const WESTERN_UNION_LABEL = "Pago por Western Union: 20 %";
