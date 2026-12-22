// «Nuestros servicios» del Inicio (ficha features/inicio-sitio.md).
// node acciones-servicios.mjs --salida <dir> [--base http://localhost:3100] [--solo ancho|celular]
import { chromium } from "playwright";
import { ENLACE, revisar } from "./saltos.mjs";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("--base", "http://localhost:3100"), out = arg("--salida", "."), SOLO = arg("--solo", "");
let fallas = 0;
const ok = (c, m) => { console.log((c ? "ok    " : "FALLA ") + m); if (!c) fallas++; };
const b = await chromium.launch();
const SEC = "[data-servicios]", HEADER = 64;
// Dónde está quieta cada tarjeta, en parte del recorrido (tiempos de apiladas.tsx: ANTES 0.12, PASO 1, MUEVE 0.8, cola 0.2).
const TOTAL = 0.12 + 3 + 0.8 + 0.2, QUIETA = [0, 1, 2, 3, 4].map((i) => (i ? 0.12 + (i - 1) + 0.88 : 0) / TOTAL);

async function abrir(w, h, extra = {}) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768, ...extra })).newPage();
  p.errs = [];
  p.on("console", (m) => m.type() === "error" && p.errs.push(`${m.text().slice(0, 160)} ${m.location().url}`));
  p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 160)));
  await p.goto(base, { waitUntil: "load", timeout: 60000 }); await p.waitForTimeout(1500);
  if (extra.javaScriptEnabled !== false) await p.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // la insignia de desarrollo de Next
  const r = await p.evaluate(() => { const r = document.querySelector("[data-recorrido]").getBoundingClientRect(); return { y: r.top + scrollY, h: r.height }; });
  p.y = (i) => r.y - HEADER + (r.h - (h - HEADER)) * QUIETA[i];
  p.ir = async (i, ms = 2200) => { await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), p.y(i)); await p.waitForTimeout(ms); };
  return p;
}
/** La tarjeta de adelante: quieta, entera, con su texto a la vista, su logo en su lugar y nadie encima. */
const adelante = (p) => p.evaluate(() => {
  const c = document.elementFromPoint(innerWidth * 0.75, innerHeight * 0.45)?.closest("[data-carta]");
  if (!c) return { i: -1 };
  const r = c.getBoundingClientRect(), t = [...c.querySelectorAll("[data-sube]")];
  const n = c.querySelector("h3").getBoundingClientRect(), renglon = c.querySelector("h3 div div") ?? c.querySelector("h3");
  const b = c.querySelector("a").getBoundingClientRect();
  return {
    i: +c.dataset.carta, quieta: c.style.transform === "none", logo: c.querySelector("[data-logo]").style.transform === "none",
    texto: t.every((e) => +getComputedStyle(e).opacity > 0.99), nombre: Math.abs(renglon.getBoundingClientRect().top - n.top) < n.height,
    ancho: Math.round(r.width - document.documentElement.clientWidth), abajo: Math.round(r.bottom - innerHeight), boton: Math.round(innerHeight - b.bottom),
    tapado: !c.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)),
  };
});
const bien = (e, i) => e.i === i && e.quieta && e.logo && e.texto && e.nombre && !e.ancho && Math.abs(e.abajo) <= 1 && e.boton >= 12 && !e.tapado;

async function escena(w, h) {
  const p = await abrir(w, h), mal = [], saltos = [], choca = [];
  for (const i of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
    await p.ir(i);
    const e = await adelante(p); if (!bien(e, i)) mal.push(`${i + 1}: ${JSON.stringify(e)}`);
    saltos.push(...(await p.evaluate(revisar, [ENLACE, `[data-carta="${i}"]`])));
    // El logo y los botones flotantes no pisan ni el nombre ni la frase.
    choca.push(...(await p.evaluate((i) => {
      const c = document.querySelector(`[data-carta="${i}"]`), l = c.querySelector("[data-logo]").getBoundingClientRect();
      const cajas = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), o = []; while (w.nextNode()) { const g = document.createRange(); g.selectNodeContents(w.currentNode); o.push(...g.getClientRects()); } return o.filter((r) => r.width > 2); };
      const pisa = (a, r) => a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top;
      const flota = [...document.querySelectorAll(".fixed a, .fixed button")].filter((e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (+s.opacity < 0.1 || s.visibility === "hidden") return false; } return true; }).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 30 && r.width < 80 && r.top > innerHeight / 2);
      const m = [];
      for (const e of [c.querySelector("h3"), c.querySelector("p")]) for (const r of cajas(e)) { if (pisa(l, r)) m.push(`${i + 1} logo sobre ${e.tagName}`); if (flota.some((f) => pisa(f, r))) m.push(`${i + 1} flotante sobre ${e.tagName}`); }
      if (c.querySelector("h3").querySelectorAll("div").length / 2 > 2) m.push(`${i + 1} nombre en más de dos renglones`);
      return m;
    }, i)));
    await p.screenshot({ path: `${out}/servicios-${w}-${i + 1}.png` });
  }
  ok(!mal.length, `${w}×${h} bajando y subiendo, cada tarjeta queda entera y completa ${mal.join(" ")}`);
  ok(!choca.length, `${w}×${h} nada pisa los textos ${[...new Set(choca)].join(" · ")}`);
  ok(!saltos.length, `${w}×${h} saltos de línea ${[...new Set(saltos)].join(" · ")}`);
  await p.ir(4, 250); await p.ir(1, 200); await p.ir(3, 2200);
  ok(bien(await adelante(p), 3), `${w}×${h} saltos seguidos a mitad de camino terminan bien`);
  ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) === 0, `${w}×${h} sin desborde`);
  if (w === 1440) {
    await p.locator(`${SEC} button[aria-label^="Ir a"]`).nth(1).click(); await p.waitForTimeout(3400);
    ok(bien(await adelante(p), 1), `1440 el logo de arriba lleva a su tarjeta ${JSON.stringify(await adelante(p))}`);
    await p.locator(`${SEC} a[href="/servicios"]`).focus(); const v = [];
    for (let i = 0; i < 5; i++) { await p.keyboard.press("Tab"); await p.waitForTimeout(3400); const e = await adelante(p); v.push(e.i + 1); if (i === 2) await p.screenshot({ path: `${out}/servicios-1440-foco.png` }); }
    ok(v.join() === "1,2,3,4,5", `1440 con Tab cada botón trae su tarjeta (${v})`);
    const u = await p.locator(`${SEC} a`).evaluateAll((l) => [...new Set(l.map((a) => a.getAttribute("href")))]);
    const s = []; for (const x of u) s.push((await p.request.get(base + x)).status());
    ok(u.length === 6 && s.every((x) => x === 200), `1440 los ${u.length} links responden ${s}`);
    await p.keyboard.press("Enter"); await p.waitForURL(/auditorias-internas/, { timeout: 30000 }).catch(() => {});
    ok(/auditorias-internas/.test(p.url()), "1440 el botón abre su página");
  }
  ok(!p.errs.length, `${w}×${h} consola limpia ${p.errs.join(" · ")}`);
}
async function lista(n, w, h, extra) {
  const p = await abrir(w, h, extra);
  const e = await p.evaluate(() => [...document.querySelectorAll("[data-carta]")].map((c) => { const r = c.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), b: Math.round(r.bottom + scrollY), ve: getComputedStyle(c).visibility === "visible" && [...c.querySelectorAll("[data-sube], h3")].every((x) => +getComputedStyle(x).opacity === 1) }; }));
  ok(e.length === 5 && e.every((x, i) => x.ve && (!i || x.y >= e[i - 1].b)), `${n}: las cinco una abajo de la otra, enteras`);
  await p.locator("[data-carta='1']").scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/servicios-${n}.png` });
}
const TODAS = {
  ancho: [() => escena(1440, 900), () => escena(1920, 911), () => escena(1366, 650), () => escena(1024, 768)],
  celular: [() => escena(360, 640), () => escena(360, 800), () => escena(375, 812), () => escena(412, 915), () => escena(768, 1024),
    () => lista("quieto-1440", 1440, 900, { reducedMotion: "reduce" }), () => lista("quieto-375", 375, 812, { reducedMotion: "reduce" }), () => lista("sinjs-1440", 1440, 900, { javaScriptEnabled: false }).catch(() => ok(false, "sin JS")), () => lista("bajo-900x420", 900, 420, {})],
};
const cola = SOLO ? [...TODAS[SOLO]] : [...TODAS.ancho, ...TODAS.celular];
await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await cola.shift()().catch((e) => ok(false, String(e).slice(0, 250))); }));
await b.close();
console.log(fallas ? `${fallas} fallas` : "todo ok");
process.exit(fallas ? 1 : 0);
