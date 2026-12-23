// Interacciones de «Descargar PDF» en la página de un curso y en su hoja (/cursos/<slug>/imprimir).
// node acciones-ficha.mjs --salida <carpeta> --slug <slug> [--base http://localhost:3100]
// Baja el PDF de verdad y lo revisa: nombre, hojas y que no lleve datos privados (CBU, DNI, domicilio).
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const salida = arg("salida", "."), slug = arg("slug"), base = arg("base", "http://localhost:3100");
if (!slug) { console.error("Falta --slug"); process.exit(2); }
fs.mkdirSync(salida, { recursive: true });
let fallas = 0;
const paso = (ok, t) => { console.log(`${ok ? "ok   " : "FALLA"} ${t}`); if (!ok) fallas++; };
const hojas = (f) => (fs.readFileSync(f, "latin1").match(/\/Type \/Page\b(?!s)/g) ?? []).length;
const codigo = slug.split("-").pop().toUpperCase();

const b = await chromium.launch();
for (const [ancho, alto, celu] of [[1440, 900, false], [375, 812, true]]) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, isMobile: celu, hasTouch: celu, acceptDownloads: true, reducedMotion: "reduce" });
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  const curso = async () => { await p.goto(`${base}/cursos/${slug}`, { waitUntil: "load" }); await p.waitForTimeout(3000); };
  const boton = () => p.getByRole("link", { name: "Descargar PDF" }).first();

  await curso();
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 25000 }).catch(() => null), boton().click()]);
  paso(!!d, `${ancho} «Descargar PDF» baja un archivo`);
  if (d) {
    const f = path.join(salida, `ficha-${codigo}-${ancho}.pdf`);
    await d.saveAs(f);
    paso(d.suggestedFilename() === `ELEVAR-${codigo}-ficha.pdf`, `${ancho} se llama ${d.suggestedFilename()}`);
    paso(hojas(f) >= 1 && fs.statSync(f).size < 400_000, `${ancho} ${hojas(f)} hojas, ${Math.round(fs.statSync(f).size / 1024)} KB`);
  }
  paso(p.url().endsWith(slug), `${ancho} sigue en la página del curso`);
  paso((await boton().count()) > 0, `${ancho} el botón vuelve a decir «Descargar PDF»`);

  // Mientras se arma avisa y un segundo toque no baja dos.
  await curso();
  await p.route("**/fonts/pdf/titillium-*", async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}); });
  let bajadas = 0; p.on("download", () => bajadas++);
  await boton().click();
  const armando = p.getByRole("link", { name: "Preparando el PDF…" }).first();
  paso(await armando.waitFor({ timeout: 4000 }).then(() => true, () => false), `${ancho} avisa «Preparando el PDF…»`);
  await p.screenshot({ path: path.join(salida, `ficha-${ancho}-preparando.png`) });
  await armando.click().catch(() => {});
  // La página tiene varios botones «Descargar PDF»: se espera a que no quede ninguno armando.
  await p.getByRole("link", { name: "Preparando el PDF…" }).waitFor({ state: "detached", timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(1500);
  paso(bajadas === 1, `${ancho} dos toques, ${bajadas} descarga`);
  await p.unroute("**/fonts/pdf/titillium-*");

  // Si no se puede armar, lo dice y deja la hoja en pantalla a un toque.
  await curso();
  await p.route("**/fonts/pdf/titillium-*", (r) => r.abort());
  await boton().click();
  const aviso = p.getByRole("alert").filter({ hasText: "No pudimos armar el PDF" }).first();
  paso(await aviso.waitFor({ timeout: 15000 }).then(() => true, () => false), `${ancho} sin la letra avisa que no pudo`);
  await p.screenshot({ path: path.join(salida, `ficha-${ancho}-error.png`) });
  await aviso.getByRole("link").click().catch(() => {});
  await p.waitForURL("**/imprimir", { timeout: 15000 }).catch(() => {});
  paso(p.url().endsWith("/imprimir"), `${ancho} del aviso se llega a la hoja en pantalla`);
  await p.unroute("**/fonts/pdf/titillium-*");

  await p.goto(`${base}/cursos/${slug}/imprimir`, { waitUntil: "load" }); await p.waitForTimeout(2500);
  const [d2] = await Promise.all([p.waitForEvent("download", { timeout: 25000 }).catch(() => null), p.getByRole("button", { name: "Descargar PDF" }).click()]);
  paso(!!d2, `${ancho} la hoja en pantalla también baja el PDF`);
  const texto = await p.locator("#ficha-pdf").innerText();
  paso(!/CBU|DNI|\d{22}|Curie|PayPal|Prex|\{\{/.test(texto), `${ancho} la ficha no muestra cuentas, DNI ni textos a confirmar`);
  const corta = await p.locator("#ficha-pdf a[href*='/cursos/']").first().getAttribute("href").catch(() => null);
  if (corta) { const r = await ctx.request.get(corta); paso(r.status() === 200 && r.url().endsWith(slug), `${ancho} el link corto ${new URL(corta).pathname} lleva al curso`); }
  paso(errores.length === 0, `${ancho} sin errores de página ${errores.slice(0, 2).join(" · ")}`);
  await ctx.close();
}
// Sin JavaScript el botón es un link a la hoja.
const sin = await (await b.newContext({ javaScriptEnabled: false })).newPage();
await sin.goto(`${base}/cursos/${slug}`);
await sin.getByRole("link", { name: "Descargar PDF" }).first().click();
paso(sin.url().endsWith("/imprimir") && (await sin.locator("#ficha-pdf h1").count()) === 1, "sin JavaScript lleva a la hoja en pantalla");
await b.close();
console.log(fallas ? `${fallas} fallas` : "todo ok");
process.exit(fallas ? 1 : 0);
