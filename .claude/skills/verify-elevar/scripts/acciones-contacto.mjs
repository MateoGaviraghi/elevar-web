// Formulario de contacto que abre WhatsApp (ficha features/contacto.md).
// node acciones-contacto.mjs --salida <dir> [--base http://localhost:3100]
// wa.me se intercepta siempre: no se manda ni se abre ningún mensaje real. Guarda de verdad dos
// consultas inventadas en la base local (el servidor frena más de 5 cada 10 minutos por IP).
import { chromium } from "playwright";
import { ENLACE, revisar } from "./saltos.mjs";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("--base", "http://localhost:3100"), out = arg("--salida", ".");
if (!/^http:\/\/localhost:/.test(base)) throw new Error("Solo en local: guarda consultas de prueba.");
let fallas = 0;
const ok = (c, m) => { console.log((c ? "ok    " : "FALLA ") + m); if (!c) fallas++; };
const b = await chromium.launch();
const D = { name: "Prueba O'Brien & Cía", company: "Laboratorio Prueba", email: "prueba.contacto@ejemplo.com", phone: "3446123456", subject: "Acreditación ISO 17025", message: "Hola 👋 ¿cuánto sale?\nSegunda línea: 100% + #1 & más" };
const ESPERADO = `Hola, soy ${D.name}, de ${D.company}.\nAsunto: ${D.subject}\n\n${D.message}\n\nMi correo es ${D.email}`;
const TARJETA = "[role=alertdialog]";

async function abrir(w, ruta, { servidor = "real", bloqueada = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 850 }, isMobile: w < 768, hasTouch: w < 768, reducedMotion: "reduce" });
  const r = { wa: [], posts: [], errs: [] };
  await ctx.route(/wa\.me|whatsapp\.com/, (x) => { r.wa.push(x.request().url()); return x.fulfill({ status: 200, contentType: "text/html", body: "simulado" }); });
  if (bloqueada) await ctx.addInitScript(() => { window.open = () => null; });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => r.errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && r.errs.push(m.text()));
  p.on("request", (q) => q.method() === "POST" && /\/leads\//.test(q.url()) && r.posts.push(q.postDataJSON()));
  if (servidor !== "real") await p.route("**/api/v1/leads/", (x) => servidor === "caido" ? x.abort() : x.request().method() === "OPTIONS" ? x.continue() : x.fulfill({ status: servidor, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(servidor === 201 ? { submitted: true } : { error: { message: "x" } }) }));
  await p.goto(base + ruta, { waitUntil: "networkidle" });
  return { ctx, p, r };
}
async function llenar(p, d = D) {
  for (const [k, v] of Object.entries(d)) await p.locator(`main [name="${k}"]`).fill(v);
  await p.locator("main form input[type=checkbox]").last().check();
}
const enviar = (p) => p.getByRole("button", { name: "Enviar por WhatsApp" }).click();
const texto = (u) => new URL(u).searchParams.get("text");
const medir = async (p, sel) => [await p.evaluate(revisar, [ENLACE, sel]), await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)];

const real = async (w, ruta) => {
  const { ctx, p, r } = await abrir(w, ruta);
  await llenar(p); await enviar(p);
  await p.locator(TARJETA).waitFor({ timeout: 20000 });
  ok(r.wa.length === 1 && new URL(r.wa[0]).pathname === "/5493446507779", `${ruta} @${w}: abre WhatsApp una vez, al número de ELEVAR`);
  ok(texto(r.wa[0]) === ESPERADO, `${ruta} @${w}: el mensaje llega igual a lo escrito`);
  ok(r.posts.length === 1 && r.posts[0].message === D.message && r.posts[0].source === "CONTACTO", `${ruta} @${w}: la consulta se guarda una vez`);
  ok(await p.locator('main [name="message"]').inputValue() === "", `${ruta} @${w}: el formulario queda vacío`);
  ok(r.errs.length === 0, `${ruta} @${w}: consola limpia ${r.errs.join("|").slice(0, 200)}`);
  await ctx.close();
};
const validacion = async () => {
  const { ctx, p, r } = await abrir(375, "/contacto", { servidor: 201 });
  await enviar(p);
  ok(await p.locator('main [aria-invalid="true"]').count() >= 4 && await p.evaluate(() => document.activeElement?.getAttribute("name")) === "name", "vacío: marca los campos y lleva al primero");
  await llenar(p, { ...D, email: "ana@lab" }); await enviar(p);
  ok(await p.getByText("Revisá el correo: le falta una parte.").isVisible(), "correo incompleto: lo dice");
  await p.locator('main [name="email"]').fill(D.email);
  await p.locator("main form input[type=checkbox]").last().uncheck(); await enviar(p);
  ok(await p.getByText("Marcá la casilla para enviar la consulta.").isVisible(), "sin la casilla: lo dice");
  ok(r.wa.length === 0 && r.posts.length === 0, "con algo mal no abre WhatsApp ni guarda");
  await ctx.close();
};
const caidas = async (servidor) => {
  const { ctx, p, r } = await abrir(375, "/contacto", { servidor });
  await llenar(p); await enviar(p);
  const aviso = p.locator("main").getByText("No pudimos guardar tu consulta en la web.", { exact: false });
  await aviso.waitFor({ timeout: 15000 });
  ok(r.wa.length === 1 && await p.locator('main [name="message"]').inputValue() === D.message, `guardado ${servidor}: WhatsApp se abrió igual y no se borra lo escrito`);
  await ctx.close();
};
const bloqueo = async () => {
  const { ctx, p, r } = await abrir(375, "/contacto", { servidor: 201, bloqueada: true });
  await llenar(p, { ...D, message: "ñ👋".repeat(1000) }); await enviar(p);
  await p.locator(TARJETA).waitFor();
  const link = p.locator(TARJETA).getByRole("link", { name: "Abrir WhatsApp" });
  ok(r.wa.length === 0 && await link.evaluate((e) => e === document.activeElement), "ventana bloqueada: la tarjeta trae el enlace, con el foco puesto");
  const t = texto(await link.getAttribute("href"));
  ok(t.includes("…") && Array.from(t).length < 1700 && !t.includes("\uFFFD") && Array.from(r.posts[0].message).length === 2000, "mensaje muy largo: se recorta en WhatsApp y se guarda entero");
  await link.click(); await p.waitForTimeout(800);
  ok(r.wa.length === 1, "el enlace de la tarjeta abre WhatsApp");
  await p.bringToFront(); await p.keyboard.press("Tab");
  ok(await p.evaluate(() => document.activeElement?.textContent) === "Listo", "Tab va a «Listo»");
  await p.keyboard.press("Tab");
  ok(await link.evaluate((e) => e === document.activeElement), "Tab vuelve al enlace y no sale de la tarjeta");
  await p.keyboard.press("Escape");
  ok(await p.locator(TARJETA).count() === 0, "Esc cierra la tarjeta");
  await ctx.close();
};
const anchos = async (w) => {
  const { ctx, p } = await abrir(w, "/contacto", { servidor: "caido" });
  await enviar(p); await p.waitForTimeout(300);
  let [s, d] = await medir(p, "main"); ok(!s.length && d <= 0, `@${w} con errores: saltos ${s.length} desborde ${d} ${JSON.stringify(s).slice(0, 300)}`);
  await llenar(p); await enviar(p); await p.getByText("No pudimos guardar", { exact: false }).waitFor();
  [s, d] = await medir(p, "main"); ok(!s.length && d <= 0, `@${w} sin guardar: saltos ${s.length} desborde ${d} ${JSON.stringify(s).slice(0, 300)}`);
  await p.screenshot({ path: `${out}/contacto-${w}-sin-guardar.png`, fullPage: true });
  await p.unroute("**/api/v1/leads/"); await p.route("**/api/v1/leads/", (x) => x.fulfill({ status: 201, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"submitted":true}' }));
  await enviar(p); await p.locator(TARJETA).waitFor(); await p.waitForTimeout(1800);
  [s, d] = await medir(p, TARJETA); ok(!s.length && d <= 0, `@${w} tarjeta: saltos ${s.length} desborde ${d} ${JSON.stringify(s).slice(0, 300)}`);
  await p.screenshot({ path: `${out}/contacto-${w}-tarjeta.png` });
  await ctx.close();
};
const tandas = [[() => real(1440, "/contacto"), () => real(375, "/"), validacion, bloqueo], [() => caidas("caido"), () => caidas(429), () => caidas(500)], [360, 375, 390, 412].map((w) => () => anchos(w)), [768, 1440, 1920].map((w) => () => anchos(w))];
for (const t of tandas) await Promise.all(t.map((f) => f().catch((e) => ok(false, String(e).slice(0, 400)))));
await b.close();
console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
