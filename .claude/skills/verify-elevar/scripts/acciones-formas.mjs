// «Cuatro formas de capacitarte» del Inicio (ficha features/inicio-sitio.md).
// node acciones-formas.mjs --salida <dir> [--base http://localhost:3100]
import { chromium } from "playwright";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("--base", "http://localhost:3100"), out = arg("--salida", ".");
let fallas = 0;
const ok = (c, m) => { console.log((c ? "ok    " : "FALLA ") + m); if (!c) fallas++; };
const b = await chromium.launch();
const SEC = "section:has([data-fuera])";

async function abrir(w, h, extra = {}) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768, ...extra })).newPage();
  p.errs = [];
  p.on("console", (m) => m.type() === "error" && p.errs.push(m.text().slice(0, 160)));
  p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160)));
  await p.goto(base, { waitUntil: "load", timeout: 60000 });
  await p.waitForTimeout(800);
  const ir = () => p.evaluate((s) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - 64, behavior: "instant" }), SEC);
  await ir(); await p.waitForTimeout(2600); await ir(); await p.waitForTimeout(300);
  return p;
}
const abiertas = (p) => p.locator(`${SEC} button[aria-expanded=true]:visible`).count();
const foto = (p, n) => p.screenshot({ path: `${out}/formas-${n}.png` });

async function escritorio() {
  const p = await abrir(1440, 900);
  await foto(p, "1440-entrada");
  const t = () => p.evaluate(() => document.querySelector("[data-fuera='0']").style.transform);
  const antes = await t();
  await p.mouse.move(400, 450); await p.waitForTimeout(1300);
  ok(antes !== (await t()), "1440 con el mouse se corren los cortes");
  for (let i = 0; i < 4; i++) {
    await p.locator(`#fm-boton-${i}`).evaluate((e) => e.click()); await p.waitForTimeout(1400);
    ok((await abiertas(p)) === 1 && (await p.locator(`#fm-boton-${i}`).getAttribute("aria-expanded")) === "true", `1440 abre la ${i + 1} y cierra la anterior`);
    await foto(p, `1440-abierta-${i + 1}`);
    const links = await p.locator(`[data-texto="${i}"] a`).evaluateAll((l) => l.map((a) => a.getAttribute("href")));
    for (const u of links) { const r = await p.request.get(base + u); if (r.status() !== 200) ok(false, `1440 ${u} responde ${r.status()}`); }
    ok(links.length > 0, `1440 la ${i + 1} tiene ${links.length} links y todos responden`);
  }
  await p.locator("[data-texto='3'] button").click(); await p.waitForTimeout(1200);
  ok((await abiertas(p)) === 0, "1440 «Cerrar» cierra");
  await p.focus("#fm-boton-1"); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  await p.keyboard.press("Tab");
  ok(await p.evaluate(() => !!document.activeElement.closest("[data-texto='1']") && document.activeElement.tagName === "A"), "1440 Tab entra al contenido abierto");
  await p.keyboard.press("Escape"); await p.waitForTimeout(1200);
  ok((await abiertas(p)) === 0 && (await p.evaluate(() => document.activeElement.id)) === "fm-boton-1", "1440 Escape cierra y el foco vuelve");
  ok(p.errs.length === 0, `1440 consola limpia ${p.errs.join(" · ")}`);
}
async function celular() {
  const p = await abrir(375, 812);
  await foto(p, "375-entrada");
  const y = (i) => p.locator(`#fc-titulo-${i}`).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
  await p.touchscreen.tap(90, await y(2)); await p.waitForTimeout(1300);
  ok(await p.locator("[aria-labelledby=fc-titulo-2][aria-expanded=true]").count(), "375 tocar abre");
  await p.touchscreen.tap(90, await y(1)); await p.waitForTimeout(1300);
  ok((await abiertas(p)) === 1 && (await p.locator("[aria-labelledby=fc-titulo-1][aria-expanded=true]").count()), "375 tocar otra cambia");
  await foto(p, "375-abierta");
  await p.touchscreen.tap(90, await y(1)); await p.waitForTimeout(1300);
  ok((await abiertas(p)) === 0, "375 tocar la abierta cierra");
  ok(p.errs.length === 0, `375 consola limpia ${p.errs.join(" · ")}`);
}
async function quieto(w, h) {
  const p = await abrir(w, h, { reducedMotion: "reduce" });
  const n = await p.locator(`${SEC} h3:visible`).evaluateAll((l) => l.filter((e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (+c.opacity < 0.9 || c.visibility === "hidden") return false; } return true; }).length);
  ok(n === 4, `${w} menos movimiento: se leen los cuatro nombres (${n})`);
  await foto(p, `${w}-quieto`);
  // Hilito: guiones oscuros en las dos últimas filas de la foto clara.
  await p.addStyleTag({ content: "nextjs-portal,.fixed{visibility:hidden!important}" });
  await p.evaluate((s) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().bottom + scrollY - innerHeight + 10, behavior: "instant" }), SEC); await p.waitForTimeout(500);
  const r = await p.evaluate(() => { const q = [...document.querySelectorAll("[data-fuera='3']")].map((e) => e.parentElement).find((e) => e.offsetHeight).getBoundingClientRect(); return { x: q.left + q.width * 0.55, y: q.bottom, ancho: q.width * 0.45 - 2 }; });
  const png = (await p.screenshot()).toString("base64");
  const guiones = await p.evaluate(async ([s, r]) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); const L = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return d[0] + d[1] + d[2]; }; const y = Math.round(r.y); let n = 0; for (let k = 0; k < r.ancho; k++) { const x = Math.round(r.x + k); if (L(x, y - 5) - Math.min(L(x, y - 1), L(x, y - 2)) > 45) n++; } return n; }, [png, r]);
  ok(guiones < 6, `${w} sin hilito en el borde (${guiones} px)`);
}
await Promise.all([escritorio(), celular(), quieto(1440, 900), quieto(375, 812), quieto(768, 1024)].map((x) => x.catch((e) => ok(false, String(e).slice(0, 250)))));
await b.close();
console.log(fallas ? `${fallas} fallas` : "todo ok");
process.exit(fallas ? 1 : 0);
