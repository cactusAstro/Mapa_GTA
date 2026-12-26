"use strict";
(() => {
const { grupos, cats, zonas, iconos, puntos } = window.MAPA;
const $ = id => document.getElementById(id);
const METROS = 32; // una unidad del mapa son 32 metros del juego
const CLAVE = "mapa-gta6-v1";
const nf = new Intl.NumberFormat("es-ES", { useGrouping: "always" });
const sinTildes = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Crea un elemento. El texto va siempre como texto, nunca como HTML. */
function h(tag, attrs, ...hijos) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else if (k in e && k !== "list" && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...hijos.flat().filter(x => x != null && x !== false));
  return e;
}

const PESTANAS = ["plan", "cats", "ruta", "mio"];

/* ------------------------------------------------------------------ datos */
const porId = new Map();
puntos.forEach(p => {
  p.cat = cats[p.c];
  p.marca = !!grupos[p.cat.g].m;
  p.t = sinTildes([p.n, p.o, p.cat.n, p.a, p.z >= 0 ? zonas[p.z].n : "", p.d, p.r, (p.f || []).flat().join(" ")].filter(Boolean).join(" "));
  p.tn = sinTildes(p.n + " " + (p.o || ""));
  porId.set(p.i, p);
});
cats.forEach((c, i) => { c.i = i; c.puntos = []; c.color = grupos[c.g].color; });
puntos.forEach(p => p.cat.puntos.push(p));
grupos.forEach((g, i) => { g.i = i; g.cats = cats.filter(c => c.g === i && c.puntos.length); });
const marcables = puntos.filter(p => p.marca).length;

/* ----------------------------------------------------------------- estado */
const todas = () => new Set(cats.filter(c => grupos[c.g].m).map(c => c.i));
const S = { hallados: new Set(), cats: todas(), zona: "", ocultar: false, noche: true, notas: {}, mios: [], ruta: [], abiertos: new Set([0, 1, 2]), pestana: "plan", vista: null, extra: {}, colecciones: new Set(), falta100: false, jugando: false, modo: "coche", paradas: 20 };
let q = "", resultados = null, visibles = [], sel = null, colocando = false, limite = 150, guardadoOk = true;

function cargar() {
  let d;
  try { d = JSON.parse(localStorage.getItem(CLAVE)); } catch { d = null; }
  if (d) aplicar(d);
}
function aplicar(d) {
  const lista = v => Array.isArray(v) ? v : [];
  S.hallados = new Set(lista(d.hallados).filter(x => typeof x === "string"));
  if (Array.isArray(d.cats)) S.cats = new Set(d.cats.map(k => cats.findIndex(c => c.k === k)).filter(i => i >= 0));
  S.zona = typeof d.zona === "string" ? d.zona : "";
  S.ocultar = !!d.ocultar;
  S.noche = d.noche !== false;
  S.notas = d.notas && typeof d.notas === "object" ? Object.fromEntries(Object.entries(d.notas).filter(([, v]) => typeof v === "string")) : {};
  S.mios = lista(d.mios).filter(m => m && typeof m.i === "string" && typeof m.n === "string" && isFinite(m.x) && isFinite(m.y))
    .map(m => ({ i: m.i, n: m.n, x: +m.x, y: +m.y, color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORES[0] }));
  S.ruta = lista(d.ruta).filter(i => porId.has(i));
  if (Array.isArray(d.abiertos)) S.abiertos = new Set(d.abiertos);
  if (d.extra && ["plan", "cats", "lista", "ruta", "mio"].includes(d.pestana)) S.pestana = d.pestana; // sin «extra» viene de la versión 1
  S.extra = d.extra && typeof d.extra === "object" ? Object.fromEntries(Object.entries(d.extra).filter(([, v]) => isFinite(v))) : {};
  S.colecciones = new Set(lista(d.colecciones).filter(k => cats.some(c => c.k === k)));
  S.falta100 = !!d.falta100;
  S.jugando = !!d.jugando && S.ruta.length > 0;
  if (MODOS.some(m => m[0] === d.modo)) S.modo = d.modo;
  if ([10, 20, 40].includes(d.paradas)) S.paradas = d.paradas;
  S.vista = d.vista && [d.vista.x, d.vista.y, d.vista.z].every(isFinite) ? d.vista : null;
}
const volcar = () => ({ ...S, hallados: [...S.hallados], cats: [...S.cats].map(i => cats[i].k), abiertos: [...S.abiertos], colecciones: [...S.colecciones] });
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(volcar())); guardadoOk = true; }
  catch { if (guardadoOk) avisar("No se ha podido guardar el progreso. Haz una copia desde «Lo mío»."); guardadoOk = false; }
}

/* ----------------------------------------------------------- 100 % del juego */
const MODOS = [["coche", "En coche"], ["aire", "Volando"], ["agua", "En el agua"], ["robos", "Robos"], ["pruebas", "Pruebas"]];
const SECCIONES = window.OBJETIVOS, OBJ = SECCIONES.flatMap(x => x[1]), objDe = Object.fromEntries(OBJ.map(o => [o.k, o]));
const titulo = p => sinTildes((p.o || p.n).replace(/\(.*?\)/g, "").replace(/^(Book|Libro):/i, "")).replace(/ \d+$/, "");
const COL = cats.filter(c => c.k.startsWith("carta-") && TAMANOS[c.k.slice(6)]);
COL.forEach(c => { c.tam = TAMANOS[c.k.slice(6)]; });
for (const o of OBJ) {
  o.puntos = o.tipo === "cartas" ? COL.flatMap(c => c.puntos) : o.tipo === "listas" ? cats.find(c => c.k === "listas").puntos
    : (o.cats || []).flatMap(k => cats.find(c => c.k === k).puntos).filter(o.si || (() => true));
  o.puntos.forEach(p => { (p.objs ||= []).push(o); p.modo ||= ["puentes", "canto", "base"].includes(p.cat.k) ? "aire" : o.modo; });
}
let cache = null; // se vacía cada vez que cambia el progreso
function progreso() {
  if (cache) return cache;
  const c = { v: {}, titulos: {}, elegidas: null };
  c.col = new Map(COL.map(x => [x, S.colecciones.has(x.k) ? x.tam : Math.min(x.tam, hechos(x.puntos))]));
  for (const o of OBJ) {
    let n;
    const h = o.puntos.filter(p => S.hallados.has(p.i));
    if (o.tipo === "cartas") n = COL.filter(x => c.col.get(x) >= x.tam).length;
    else if (o.tipo === "listas") n = ["The Sniper", "The Vault"].filter(t => { const l = o.puntos.filter(p => p.n.startsWith(t)); return l.length && l.every(p => S.hallados.has(p.i)); }).length;
    else if (o.unico) n = (c.titulos[o.k] = new Set(h.map(titulo))).size;
    else n = h.length * (o.doble ? 2 : 1);
    c.v[o.k] = Math.max(0, n + (S.extra[o.k] || 0));
  }
  // Las colecciones que faltan, empezando por las que menos cartas necesitan
  const faltan = objDe.cartas.pide - c.v.cartas;
  c.elegidas = new Set(COL.filter(x => c.col.get(x) < x.tam).sort((a, b) => (a.tam - c.col.get(a)) - (b.tam - c.col.get(b))).slice(0, Math.max(0, faltan)));
  c.listo = o => c.v[o.k] >= o.pide;
  c.listos = OBJ.filter(c.listo);
  return cache = c;
}
/** ¿Sirve este punto para algo que aún falte del 100 %? */
function necesario(p, c = progreso()) {
  if (!p.objs || S.hallados.has(p.i)) return false;
  return p.objs.some(o => !c.listo(o) && (o.tipo !== "cartas" || c.elegidas.has(p.cat)) && !(o.unico && c.titulos[o.k].has(titulo(p))));
}

/* --------------------------------------------------------------- búsqueda */
let vocabulario = null;
function distancia(a, b, max) { // letras de diferencia entre dos palabras, hasta max
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] !== b[j - 1]));
    fila = nueva;
  }
  return fila[b.length];
}
function buscar(texto) {
  const pal = sinTildes(texto).split(" ").filter(Boolean);
  if (!pal.length) return null;
  const probar = grupos => puntos.filter(p => grupos.every(g => g.some(w => p.t.includes(w))));
  let r = probar(pal.map(w => [w]));
  let usadas = pal;
  if (!r.length) { // nada tal cual: admite una errata por palabra (dos si es larga)
    vocabulario ||= [...new Set(puntos.flatMap(p => p.t.split(" ")))].filter(w => w.length > 3);
    const alt = pal.map(w => {
      if (puntos.some(p => p.t.includes(w))) return [w];
      const max = w.length > 7 ? 2 : 1;
      return w.length < 4 ? [w] : [w, ...vocabulario.filter(v => distancia(w, v, max) <= max)];
    });
    r = probar(alt);
    usadas = alt.flat();
  }
  const nota = p => usadas.reduce((s, w) => s + (p.tn.startsWith(w) ? 4 : (" " + p.tn).includes(" " + w) ? 3 : p.tn.includes(w) ? 2 : 0), 0);
  return r.map(p => [nota(p), p]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

/* ------------------------------------------------------------------- mapa */
const ll = p => [-p.y, p.x];
const mapa = L.map("mapa", {
  crs: L.CRS.Simple, minZoom: -.5, maxZoom: 8, zoomSnap: .5, wheelPxPerZoomLevel: 90, zoomControl: false,
  maxBounds: [[-960, 0], [-20, 1000]], maxBoundsViscosity: .6, attributionControl: true,
});
mapa.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
mapa.attributionControl.addAttribution('Datos: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noopener">Open GTA 6 Map</a>, CC BY 4.0');
const ENTERO = [[-790, 185], [-205, 645]];
let base = null;
function ponerLuz() {
  const nueva = L.tileLayer(`mapa/${S.noche ? "noche" : "dia"}/{z}/{z},{y},{x}.webp`, {
    tileSize: 256, minZoom: -2, maxZoom: 8, minNativeZoom: -2, maxNativeZoom: 5, noWrap: true, bounds: [[-800, 160], [-160, 832]], keepBuffer: 3,
  }).addTo(mapa);
  if (base) mapa.removeLayer(base);
  base = nueva;
  $("mapa").classList.toggle("dia", !S.noche);
  $("luz").textContent = S.noche ? "Ver de día" : "Ver de noche";
}

// Iconos: la chincheta del proyecto o, si no hay, el dibujo en blanco sobre el color del grupo
const fuenteIcono = c => c.pin ? `iconos/pins/${c.pin}.webp`
  : "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#160d22" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconos[c.ico]}</svg>`);
const imagenes = new Map();
function imagen(c) {
  const src = fuenteIcono(c);
  let im = imagenes.get(src);
  if (!im) { im = new Image(); im.onload = () => pintar(); im.src = src; imagenes.set(src, im); }
  return im;
}
const iconoHTML = c => h("img", { class: "ico" + (c.pin ? "" : " redondo"), src: fuenteIcono(c), alt: "", style: c.pin ? null : `background:${c.color}` });

mapa.createPane("puntos").style.zIndex = 450;
const Capa = L.Renderer.extend({
  options: { pane: "puntos", padding: .3 },
  _initContainer() { this._container = document.createElement("canvas"); this._container.style.pointerEvents = "none"; },
  _destroyContainer() { this._container.remove(); this._container = null; },
  _updatePaths() {},
  _update() {
    if (this._map._animatingZoom && this._bounds) return;
    L.Renderer.prototype._update.call(this);
    const b = this._bounds, t = b.getSize(), k = devicePixelRatio || 1, c = this._container;
    L.DomUtil.setPosition(c, b.min);
    c.width = t.x * k; c.height = t.y * k; c.style.width = t.x + "px"; c.style.height = t.y + "px";
    this.dibujar();
  },
  dibujar() {
    if (!this._container || !this._bounds) return;
    const k = devicePixelRatio || 1, g = this._container.getContext("2d"), b = this._bounds;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this._container.width, this._container.height);
    g.setTransform(k, 0, 0, k, -b.min.x * k, -b.min.y * k);
    const vista = L.bounds(b.min.subtract([40, 40]), b.max.add([40, 40]));
    enPantalla = [];
    for (const p of visibles) {
      const o = mapa.latLngToLayerPoint(ll(p));
      if (vista.contains(o)) enPantalla.push({ p, x: o.x, y: o.y });
    }
    enPantalla.sort((a, c) => a.y - c.y);
    chinchetas = enPantalla.length <= 420 || mapa.getZoom() >= 5;
    this.ruta(g);
    this.escudos(g);
    const r = Math.max(1.7, Math.min(5, (enPantalla.length > 2500 ? 1.7 : 2.8) + mapa.getZoom() * .7));
    for (const e of enPantalla) if (e.p !== sel) this.punto(g, e, r);
    for (const m of S.mios) { const o = mapa.latLngToLayerPoint(ll(m)); this.mio(g, o, m); }
    if (sel) {
      const o = mapa.latLngToLayerPoint(ll(sel));
      if (sel.color) this.mio(g, o, sel);
      else {
        for (const [x, y, rad] of sel.s || []) {
          const c = mapa.latLngToLayerPoint([-y, x]), e = mapa.latLngToLayerPoint([-y, x + rad]);
          g.beginPath(); g.arc(c.x, c.y, e.x - c.x, 0, 7); g.fillStyle = "#2fe0d033"; g.fill(); g.strokeStyle = "#2fe0d0"; g.lineWidth = 2; g.stroke();
        }
        const antes = chinchetas; chinchetas = true; this.punto(g, { p: sel, x: o.x, y: o.y }, r); chinchetas = antes;
      }
      g.beginPath(); g.arc(o.x, o.y, 24, 0, 7); g.lineWidth = 5; g.strokeStyle = "#130d1c"; g.stroke(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke();
    }
    this.numeros(g);
    this.nombres(g, vista);
  },
  escudos(g) {
    if (mapa.getZoom() < 1.5) return;
    g.font = "700 11px Avenir Next, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    for (const [ref, x, y] of window.ESCUDOS || []) {
      const o = mapa.latLngToLayerPoint([-y, x]), w = g.measureText(ref).width + 12;
      g.beginPath(); g.roundRect(o.x - w / 2, o.y - 9, w, 18, 5); g.fillStyle = "#1f5fa8"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke();
      g.fillStyle = "#fff"; g.fillText(ref, o.x, o.y + .5);
    }
  },
  /** Nombres de sitios, como en un mapa de calles: los importantes primero y sin pisarse. */
  nombres(g, vista) {
    rotulados = [];
    const z = mapa.getZoom();
    if (z < 4) return;
    const cajas = enPantalla.filter(() => chinchetas).map(e => [e.x - 15, e.y - 17, e.x + 15, e.y + 17]);
    const choca = c => cajas.some(k => c[0] < k[2] && c[2] > k[0] && c[1] < k[3] && c[3] > k[1]);
    g.font = "600 12px Avenir Next, sans-serif"; g.textAlign = "left"; g.textBaseline = "middle"; g.lineJoin = "round";
    let n = 0;
    for (const p of SITIOS) {
      if (z < p.desde) break;
      const o = mapa.latLngToLayerPoint(ll(p));
      if (!vista.contains(o)) continue;
      const t = p.n.length > 30 ? p.n.slice(0, 29) + "…" : p.n, w = g.measureText(t).width, c = [o.x - 6, o.y - 8, o.x + 10 + w, o.y + 8];
      if (choca(c)) continue;
      cajas.push(c); rotulados.push({ p, c });
      g.beginPath(); g.arc(o.x, o.y, 4, 0, 7); g.fillStyle = p.cat.color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = S.noche ? "#130d1c" : "#fff"; g.stroke();
      g.lineWidth = 3.5; g.strokeStyle = S.noche ? "#0b1622" : "#ffffffe6"; g.strokeText(t, o.x + 8, o.y);
      g.fillStyle = S.noche ? "#dfe8f5" : "#33284a"; g.fillText(t, o.x + 8, o.y);
      if (++n > 260) break;
    }
  },
  punto(g, { p, x, y }, r) {
    const c = p.cat, hecho = S.hallados.has(p.i);
    if (!chinchetas) {
      g.beginPath(); g.arc(x, y, r, 0, 7);
      g.globalAlpha = hecho ? .4 : 1; g.fillStyle = c.color; g.fill();
      if (r > 2.7) { g.lineWidth = 1; g.strokeStyle = "#130d1c"; g.stroke(); }
      g.globalAlpha = 1;
      return;
    }
    const im = imagen(c);
    g.globalAlpha = hecho ? .45 : 1;
    if (c.pin) { if (im.complete && im.naturalWidth) g.drawImage(im, x - 14, y - 16, 28, 32); }
    else {
      g.beginPath(); g.arc(x, y, 13, 0, 7); g.fillStyle = c.color; g.fill(); g.lineWidth = 2; g.strokeStyle = "#130d1c"; g.stroke();
      if (im.complete && im.naturalWidth) g.drawImage(im, x - 8, y - 8, 16, 16);
    }
    g.globalAlpha = 1;
    if (hecho) {
      g.beginPath(); g.arc(x + 10, y - 11, 7.5, 0, 7); g.fillStyle = "#3ddc97"; g.fill();
      g.beginPath(); g.moveTo(x + 6.6, y - 11); g.lineTo(x + 9.2, y - 8.4); g.lineTo(x + 13.6, y - 13.6); g.lineWidth = 2; g.strokeStyle = "#0b2a1d"; g.stroke();
    }
  },
  mio(g, o, m) {
    g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x - 9, o.y - 15); g.arc(o.x, o.y - 21, 11, Math.PI * .82, Math.PI * 2.18); g.closePath();
    g.fillStyle = m.color; g.fill(); g.lineWidth = 2; g.strokeStyle = "#130d1c"; g.stroke();
    g.beginPath(); g.arc(o.x, o.y - 21, 4, 0, 7); g.fillStyle = "#130d1c"; g.fill();
  },
  ruta(g) {
    if (S.ruta.length < 2) return;
    g.beginPath();
    S.ruta.forEach((i, n) => { const o = mapa.latLngToLayerPoint(ll(porId.get(i))); n ? g.lineTo(o.x, o.y) : g.moveTo(o.x, o.y); });
    g.lineJoin = "round"; g.lineWidth = 6; g.strokeStyle = "#130d1ccc"; g.stroke(); g.lineWidth = 3; g.strokeStyle = "#2fe0d0"; g.stroke();
  },
  numeros(g) {
    g.font = "700 11px Avenir Next, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    S.ruta.forEach((i, n) => {
      const o = mapa.latLngToLayerPoint(ll(porId.get(i))), hecho = S.hallados.has(i);
      g.beginPath(); g.arc(o.x - 11, o.y - 12, 9, 0, 7); g.fillStyle = hecho ? "#3ddc97" : "#2fe0d0"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#130d1c"; g.stroke();
      g.fillStyle = "#06211f"; g.fillText(hecho ? "✓" : n + 1, o.x - 11, o.y - 11.5);
    });
  },
});
let enPantalla = [], rotulados = [], chinchetas = false, pedido = 0;
const NIVEL = { ciudades: 9, aeropuertos: 4, monumentos: 4.5, hospitales: 5, comisarias: 5, ferris: 5, puertos: 5, naturaleza: 5, hoteles: 5.5, ocio: 5.5, ammu: 5.5, publicos: 6, discotecas: 6, otrotransporte: 6, bomberos: 6, estaciones: 6, tropa: 6.5, talleres: 6.5, concesionarios: 6.5, restaurantes: 6.5, bares: 6.5, edificios: 6.5, otrastiendas: 7, cafes: 7, gasolineras: 7, aparcamientos: 7 };
const SITIOS = puntos.filter(p => NIVEL[p.cat.k] && NIVEL[p.cat.k] < 9).map(p => (p.desde = NIVEL[p.cat.k], p)).sort((a, b) => a.desde - b.desde);
const capa = new Capa();
function pintar() { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; capa.dibujar(); }); }

/** El punto (o marcador propio) que hay bajo el ratón. */
function bajo(o) {
  for (const m of S.mios) { const c = mapa.latLngToLayerPoint(ll(m)); if (Math.hypot(c.x - o.x, c.y - 18 - o.y) < 17) return m; }
  let mejor = null, d = chinchetas ? 17 : 10;
  for (const e of enPantalla) { const n = Math.hypot(e.x - o.x, e.y - o.y); if (n <= d) { d = n; mejor = e.p; } }
  if (!mejor) for (const i of S.ruta) { const p = porId.get(i), c = mapa.latLngToLayerPoint(ll(p)); if (Math.hypot(c.x - o.x, c.y - o.y) < 17) return p; }
  if (!mejor) for (const { p, c } of rotulados) if (o.x > c[0] && o.x < c[2] && o.y > c[1] && o.y < c[3]) return p;
  return mejor;
}
mapa.on("contextmenu", e => { // clic derecho: marcar sin abrir nada
  const p = bajo(e.layerPoint);
  if (!p?.marca) return;
  const si = !S.hallados.has(p.i);
  marcar([p], si); avisar(si ? `«${p.n}» encontrado.` : `«${p.n}» sin marcar.`, () => marcar([p], !si));
});
mapa.on("click", e => {
  if (colocando) { colocar(false); return dialogoMarcador({ x: e.latlng.lng, y: -e.latlng.lat }); }
  const p = bajo(e.layerPoint);
  p ? elegir(p) : cerrarFicha();
});
let ultimo = null;
mapa.on("mousemove", e => {
  const p = colocando ? null : bajo(e.layerPoint), t = $("etiqueta");
  $("mapa").classList.toggle("encima", !!p);
  if (!p) return void (t.hidden = true, ultimo = null);
  const c = mapa.latLngToContainerPoint(ll(p)), abajo = p.p && c.y < 230;
  if (p !== ultimo) {
    ultimo = p;
    t.replaceChildren(p.p ? h("img", { src: foto(p), alt: "" }) : "", h("span", null, p.n), h("small", null, p.cat ? p.cat.n + (S.hallados.has(p.i) ? " · encontrado" : "") : "Marcador mío"));
  }
  t.classList.toggle("abajo", !!abajo);
  t.style.left = Math.max(130, Math.min(mapa.getSize().x - 130, c.x)) + "px"; t.style.top = (p.cat ? c.y : c.y - 16) + "px"; t.hidden = false;
});
mapa.on("mouseout movestart zoomstart", () => { $("etiqueta").hidden = true; ultimo = null; });
const foto = p => "fotos/" + encodeURIComponent(p.p);
mapa.on("moveend", () => {
  const c = mapa.getCenter();
  S.vista = { x: c.lng, y: -c.lat, z: mapa.getZoom() };
  guardar();
  escala();
});

function escala() { // regla de distancia, redondeada a una cifra cómoda
  const m = 110 / 2 ** mapa.getZoom() * METROS, b = 10 ** Math.floor(Math.log10(m)), v = [5, 2, 1].map(x => x * b).find(x => x <= m);
  $("escala").textContent = v >= 1000 ? v / 1000 + " km" : v + " m";
  $("escala").style.width = v / METROS * 2 ** mapa.getZoom() + "px";
}
function volarA(p, z) {
  const zoom = Math.max(mapa.getZoom(), z || 4), ancho = innerWidth <= 760;
  // deja el punto en el hueco libre, no debajo de la ficha
  const conFicha = !$("ficha").hidden;
  const c = mapa.unproject(mapa.project(ll(p), zoom).add(ancho ? [0, innerHeight * (conFicha ? .28 : .12)] : [conFicha ? 200 : 0, S.jugando ? 70 : 0]), zoom);
  matchMedia("(prefers-reduced-motion: reduce)").matches ? mapa.setView(c, zoom, { animate: false }) : mapa.flyTo(c, zoom, { duration: .6 });
}

/* ---------------------------------------------------------------- filtros */
const enZona = p => !S.zona || (S.zona === "fuera" ? p.z < 0 : p.z >= 0 && zonas[p.z].n === S.zona);
function filtrar() {
  cache = null;
  visibles = (resultados || puntos).filter(p => (resultados || S.cats.has(p.c)) && enZona(p) && !(S.ocultar && S.hallados.has(p.i)) && (resultados || !S.falta100 || necesario(p)));
}
function actualizar() { filtrar(); pintar(); pintarPanel(); guardar(); }

const deGrupo = k => cats.filter(c => grupos[c.g].k === k).map(c => c.i);
const deClave = (...k) => cats.filter(c => k.includes(c.k)).map(c => c.i);
const catsCien = () => [...new Set(OBJ.flatMap(o => o.puntos.map(p => p.c)))];
const RAPIDOS = [
  ["Todo", () => [...todas()]],
  ["Lo que falta para el 100 %", catsCien, 1],
  ["Saltos", () => deClave("saltos")],
  ["Cartas", () => deGrupo("cartas")],
  ["Coleccionables", () => deGrupo("coleccionables")],
  ["Dinero", () => deGrupo("dinero")],
  ["Vehículos", () => deGrupo("vehiculos")],
  ["Armas", () => deClave("unicas", "armas", "chalecos", "ammu")],
  ["Tiendas", () => [...deGrupo("tiendas"), ...deGrupo("comida")]],
  ["Nada", () => []],
];
const iguales = (a, b) => a.size === b.length && b.every(x => a.has(x));
function mostrar(indices, falta = false) { S.cats = new Set(indices); S.falta100 = falta; quitarBusqueda(); actualizar(); }
function pintarRapidos() {
  $("rapidos").replaceChildren(...RAPIDOS.map(([n, f, falta]) => h("button", {
    "aria-pressed": String(!resultados && S.falta100 === !!falta && iguales(S.cats, f())), "data-f": "r" + n, onclick: () => mostrar(f(), !!falta),
  }, n)));
}
function quitarBusqueda() { q = ""; $("q").value = ""; resultados = null; limite = 150; }

/* ------------------------------------------------------------------ panel */
const hechos = l => l.reduce((n, p) => n + S.hallados.has(p.i), 0);
const lugar = p => p.a || (p.z >= 0 ? zonas[p.z].n : "Cerca de " + zonas[p.q].n);

function pintarPanel() {
  cache = null;
  const pr = progreso(), l = pr.listos.length;
  $("total").textContent = l === OBJ.length ? "¡100 % completado!" : `${l} de ${OBJ.length} objetivos del 100 %`;
  $("disco").style.transform = `translateY(${13 - 24 * l / OBJ.length}px)`; // el sol sale según avanzas
  $("ocultar").checked = S.ocultar;
  $("zona").value = S.zona;
  const foco = document.activeElement?.dataset?.f; // para devolver el foco a lo que se vuelve a dibujar
  pintarRapidos();
  const pest = resultados ? "lista" : S.pestana, arriba = pest === "lista" ? "cats" : pest;
  for (const t of PESTANAS) { $("t-" + t).setAttribute("aria-selected", t === arriba); $("t-" + t).tabIndex = t === arriba ? 0 : -1; }
  for (const t of ["plan", "cats", "lista", "ruta", "mio"]) $("p-" + t).hidden = t !== pest;
  $("explorar").hidden = arriba !== "cats";
  $("v-cats").setAttribute("aria-pressed", pest === "cats"); $("v-lista").setAttribute("aria-pressed", pest === "lista");
  $("v-lista").textContent = resultados ? "Resultados" : `Lista (${nf.format(visibles.length)})`;
  $("t-ruta").textContent = S.ruta.length ? `Ruta (${S.ruta.filter(i => S.hallados.has(i)).length}/${S.ruta.length})` : "Ruta";
  ({ plan: pintarPlan, cats: pintarCats, lista: pintarLista, ruta: pintarRuta, mio: pintarMio })[pest]();
  pintarJuego();
  if (foco && document.activeElement?.dataset?.f !== foco) document.querySelector(`#panel [data-f="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
}

/* ------------------------------------------------------------- plan 100 % */
let abierto = null; // objetivo desplegado
const cifra = (o, v) => o.tipo === "$" ? nf.format(v) + " $" : nf.format(v);
function ponerCifra(o, v) { // guarda la diferencia con lo marcado, para que cada marca siga sumando
  const auto = progreso().v[o.k] - (S.extra[o.k] || 0);
  S.extra[o.k] = Math.max(0, Math.round(v) || 0) - auto;
  if (!S.extra[o.k]) delete S.extra[o.k];
  actualizar(); if (sel) pintarFicha();
}
function pintarPlan() {
  const c = progreso(), peso = c.listos.reduce((s, o) => s + o.peso, 0), faltan = cats.length && puntos.reduce((n, p) => n + (p.modo === S.modo && necesario(p, c)), 0);
  const filaObj = o => {
    const v = c.v[o.k], ya = c.listo(o), ab = abierto === o.k, puntosQ = o.puntos.filter(p => necesario(p, c) && p.objs.includes(o)).length;
    return h("div", { class: "objetivo" + (ya ? " listo" : "") },
      h("button", { class: "linea", "aria-expanded": String(ab), "data-f": "o" + o.k, onclick: () => { abierto = ab ? null : o.k; pintarPanel(); } },
        h("span", null, o.n), h("em", null, o.tipo === "si" ? (ya ? "Hecho" : "Pendiente") : ya ? "Hecho" : `${cifra(o, v)} de ${cifra(o, o.pide)}`),
        h("i", { class: "barra" }, h("b", { style: `width:${Math.min(100, v / o.pide * 100)}%` }))),
      ab ? h("div", { class: "detalle" },
        o.nota ? h("p", null, o.nota) : null,
        o.tipo === "si" ? h("label", { class: "interruptor" }, h("input", { type: "checkbox", checked: ya, "data-f": "x" + o.k, onchange: e => ponerCifra(o, e.target.checked ? 1 : 0) }), "Ya la he terminado")
          : h("div", { class: "cuenta" }, h("label", { for: "n-" + o.k }, "Llevo"),
            h("input", { id: "n-" + o.k, "data-f": "n" + o.k, type: "number", min: 0, step: o.tipo === "$" ? 1000 : 1, inputmode: "numeric", value: String(v), onchange: e => ponerCifra(o, +e.target.value) }),
            o.tipo === "$" ? "$" : h("button", { "aria-label": `Sumar uno a ${o.n}`, "data-f": "m" + o.k, onclick: () => ponerCifra(o, v + 1) }, "+1"),
            h("small", null, `Pide ${cifra(o, o.pide)}${o.total && o.total !== o.pide ? ` de ${cifra(o, o.total)}` : ""}`)),
        o.tipo === "cartas" ? h("div", { class: "colecciones" }, [...COL].sort((a, b) => (c.col.get(b) >= b.tam) - (c.col.get(a) >= a.tam) || c.elegidas.has(b) - c.elegidas.has(a) || (a.tam - c.col.get(a)) - (b.tam - c.col.get(b))).map(x => {
          const n = c.col.get(x), si = n >= x.tam;
          return h("div", { class: "cat" + (si || c.elegidas.has(x) ? "" : " sobra") },
            h("label", null, h("input", { type: "checkbox", checked: si, "aria-label": `Colección completa: ${x.n}`, "data-f": "k" + x.k, disabled: si && !S.colecciones.has(x.k),
              onchange: e => { e.target.checked ? S.colecciones.add(x.k) : S.colecciones.delete(x.k); actualizar(); } }),
            h("span", null, x.n), h("em", null, si ? "Completa" : c.elegidas.has(x) ? `${n}/${x.tam}` : "No hace falta")),
            h("button", { class: "texto", "data-f": "l" + x.k, "aria-label": `Ver ${x.n} en el mapa`, onclick: () => verEnMapa([x.i]) }, "Ver"));
        })) : null,
        h("div", { class: "botones" },
          !ya && puntosQ ? h("button", { class: "principal", onclick: () => rutaCien(o) }, "Hacer una ruta de esto") : null,
          o.tipo !== "cartas" && (o.puntos.length || o.ver) ? h("button", { onclick: () => verEnMapa([...new Set([...o.puntos.map(p => p.c), ...deClave(...(o.ver || []))])]) }, "Ver en el mapa") : null)) : null);
  };
  $("p-plan").replaceChildren(
    h("div", { class: "rapida" },
      h("h2", null, "¿Qué hago ahora?"),
      h("p", null, faltan ? `Elige cómo quieres ir. Te junto ${S.paradas} cosas que te faltan y que están cerca entre sí.` : "De esto ya no te falta nada. Prueba con otra forma."),
      h("div", { class: "modos", role: "group", "aria-label": "Cómo quieres ir" }, MODOS.map(([k, n]) => h("button", { "aria-pressed": String(S.modo === k), "data-f": "d" + k, onclick: () => { S.modo = k; guardar(); pintarPanel(); } }, n))),
      h("div", { class: "modos", role: "group", "aria-label": "Número de paradas" }, [10, 20, 40].map(n => h("button", { "aria-pressed": String(S.paradas === n), "data-f": "q" + n, onclick: () => { S.paradas = n; guardar(); pintarPanel(); } }, `${n} paradas`))),
      h("div", { class: "botones" },
        h("button", { class: "principal grande", disabled: !faltan, onclick: () => rutaCien(null) }, "Llévame a la mejor zona"),
        h("button", { disabled: !faltan, onclick: () => rutaCien(null, true) }, "Empezar por lo que veo"))),
    h("details", { class: "ayuda" }, h("summary", null, "Ya llevo cosas hechas"),
      h("p", null, "Abre cada objetivo y escribe lo que llevas en «Llevo». El juego lo enseña en Progreso > Estadísticas > 100 % Completion cuando acabas la historia. Desde ahí, cada punto que marques suma solo.")),
    ...SECCIONES.map(([n, l]) => { const p = l.filter(o => !c.listo(o)); return p.length ? h("div", { class: "seccion" }, h("h2", null, n), p.map(filaObj)) : null; }).filter(Boolean),
    c.listos.length ? h("div", { class: "seccion" }, h("h2", null, `Hechos: ${c.listos.length}`), h("p", { class: "vale" }, `Suman alrededor del ${peso} % del juego.`), c.listos.map(filaObj)) : "");
}
function verEnMapa(indices) {
  S.zona = ""; mostrar(indices); S.pestana = "lista"; pintarPanel(); guardar(); encuadrar(visibles); $("panel").classList.remove("abierto");
}
/** Junta una ruta con lo que falta del 100 %, sin pasarse de lo que pide cada objetivo. */
function rutaCien(o, aqui) {
  const c = progreso(), l = puntos.filter(p => necesario(p, c) && (o ? p.objs.includes(o) : p.modo === S.modo));
  if (!l.length) return avisar("No queda nada de esto por hacer.");
  const max = S.paradas;
  const tramo = ini => { // siempre al más cercano que aún haga falta
    const quedan = new Set(l), cupo = Object.fromEntries(OBJ.map(x => [x.k, x.tipo || x.unico ? Infinity : Math.ceil((x.pide - c.v[x.k]) / (x.doble ? 2 : 1))])), vistos = new Set(), res = [];
    let a = ini, km = 0;
    while (res.length < max && quedan.size) {
      let m = null, d = Infinity;
      for (const p of quedan) { const n = dist(a, p); if (n < d) { d = n; m = p; } }
      quedan.delete(m);
      const sirve = m.objs.some(x => cupo[x.k] > 0 && !(x.unico && vistos.has(x.k + titulo(m))));
      if (!sirve) continue;
      m.objs.forEach(x => { cupo[x.k]--; if (x.unico) vistos.add(x.k + titulo(m)); });
      if (res.length) km += d;
      res.push(m); a = m;
    }
    return { res, km };
  };
  let mejor;
  if (aqui) {
    const m = mapa.getCenter(), centro = sel?.cat ? sel : { x: m.lng, y: -m.lat };
    mejor = tramo(centro);
  } else {
    const paso = Math.max(1, Math.floor(l.length / 70));
    for (let i = 0; i < l.length; i += paso) { const t = tramo(l[i]); if (!mejor || t.res.length > mejor.res.length || t.res.length === mejor.res.length && t.km < mejor.km) mejor = t; }
  }
  S.ruta = ordenar(mejor.res, mejor.res[0]).map(p => p.i);
  jugar();
}

function pintarCats() {
  $("p-cats").replaceChildren(...grupos.map(g => {
    const todos = g.cats.flatMap(c => c.puntos), si = hechos(todos), on = g.cats.filter(c => S.cats.has(c.i)).length, abierto = S.abiertos.has(g.i);
    return h("div", { class: "grupo" },
      h("div", null,
        h("input", {
          type: "checkbox", checked: on === g.cats.length, indeterminate: on > 0 && on < g.cats.length, "aria-label": `Mostrar ${g.n}`, "data-f": "g" + g.i,
          onchange: () => { S.falta100 = false; const poner = on < g.cats.length; g.cats.forEach(c => poner ? S.cats.add(c.i) : S.cats.delete(c.i)); actualizar(); },
        }),
        h("button", {
          class: "plegar", "aria-expanded": String(abierto), "data-f": "p" + g.i,
          onclick: () => { abierto ? S.abiertos.delete(g.i) : S.abiertos.add(g.i); guardar(); pintarPanel(); },
        }, h("i", { style: `background:${g.color}` }), h("h2", null, g.n), h("span", null, g.m ? `${nf.format(si)}/${nf.format(todos.length)}` : nf.format(todos.length)))),
      g.m ? h("div", { class: "barra" }, h("b", { style: `width:${si / todos.length * 100}%;background:${g.color}` })) : null,
      abierto ? g.cats.map(c => {
        const t = c.puntos.length, s = hechos(c.puntos);
        return h("div", { class: "cat" },
          h("label", null,
            h("input", { type: "checkbox", checked: S.cats.has(c.i), "data-f": "c" + c.i, onchange: e => { S.falta100 = false; e.target.checked ? S.cats.add(c.i) : S.cats.delete(c.i); actualizar(); } }),
            iconoHTML(c), h("span", null, c.n), h("em", { class: g.m && s === t ? "completa" : null }, g.m ? `${nf.format(s)}/${nf.format(t)}` : nf.format(t))),
          h("button", { class: "texto", "aria-label": `Ver solo ${c.n}`, "data-f": "s" + c.i, onclick: () => { mostrar([c.i]); encuadrar(visibles); } }, "Solo"));
      }) : null);
  }));
}

function fila(p, delante, detras) {
  const hecho = S.hallados.has(p.i);
  return h("div", { class: "fila" + (hecho ? " hecho" : "") + (p === sel ? " sel" : "") },
    h("button", { class: "ir", "data-f": "i" + p.i, onclick: () => { elegir(p, true); $("panel").classList.remove("abierto"); } },
      delante, p.p ? h("img", { class: "mini", src: foto(p), alt: "", loading: "lazy" }) : delante ? null : iconoHTML(p.cat), h("span", null, h("b", null, p.n), h("small", null, detras || `${p.cat.n} · ${lugar(p)}`))),
    p.marca ? h("input", { type: "checkbox", checked: hecho, "data-f": "h" + p.i, "aria-label": `Encontrado: ${p.n}`, onchange: () => marcar([p], !hecho) }) : null);
}

function pintarLista() {
  const l = visibles, faltan = l.filter(p => p.marca && !S.hallados.has(p.i)), cont = $("p-lista");
  if (!l.length) {
    return cont.replaceChildren(h("div", { class: "vacio" },
      h("p", null, resultados ? `No hay nada con «${q}»${S.zona || S.ocultar ? " con estos filtros" : ""}. Prueba con menos palabras.` : S.cats.size ? "Aquí no queda nada con estos filtros." : "No hay ninguna categoría encendida."),
      h("button", { onclick: () => { S.zona = ""; S.ocultar = false; S.falta100 = false; if (!resultados) S.cats = todas(); actualizar(); } }, resultados ? "Quitar filtros" : "Mostrar todo")));
  }
  const orden = resultados ? l : [...l].sort((a, b) => a.c - b.c || a.n.localeCompare(b.n, "es", { numeric: true }));
  const catsQ = resultados && q.trim().length > 2 ? cats.filter(c => c.puntos.length && sinTildes(c.n).includes(sinTildes(q))).slice(0, 4) : [];
  cont.replaceChildren(
    ...catsQ.map(c => h("div", { class: "fila" }, h("button", { class: "ir", onclick: () => verEnMapa([c.i]) },
      iconoHTML(c), h("span", null, h("b", null, c.n), h("small", null, `Ver la categoría entera (${nf.format(c.puntos.length)})`))))),
    h("div", { class: "cabeza" }, h("p", null, `${nf.format(l.length)} ${l.length === 1 ? "punto" : "puntos"}` + (faltan.length ? `, ${faltan.length === l.length ? "todos" : nf.format(faltan.length)} por encontrar` : "")),
      faltan.length && faltan.length <= 2000 ? h("button", { class: "texto", onclick: () => confirmar(`¿Marcar ${nf.format(faltan.length)} como encontrados?`, "Se marcan todos los de esta lista. Podrás deshacerlo justo después.", "Marcar todos", () => marcar(faltan, true)) }, "Marcar todos") : null),
    ...orden.slice(0, limite).map(p => fila(p)),
    orden.length > limite ? h("div", { class: "cabeza" }, h("button", { onclick: () => { limite += 300; pintarPanel(); } }, `Mostrar más (quedan ${nf.format(orden.length - limite)})`)) : "");
}

/* ------------------------------------------------------------------- ruta */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const metros = u => { const m = u * METROS; return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} km`; };
const largo = r => r.reduce((s, p, i) => s + (i ? dist(p, r[i - 1]) : 0), 0);
const MAX_RUTA = 60;
function candidatos() {
  const b = mapa.getBounds();
  return visibles.filter(p => p.marca && !S.hallados.has(p.i) && b.contains(ll(p)));
}
function ordenar(l, inicio) { // vecino más cercano y después se deshacen los cruces
  const quedan = new Set(l), r = [];
  let a = inicio;
  while (quedan.size) { let m, d = Infinity; for (const p of quedan) { const n = dist(a, p); if (n < d) { d = n; m = p; } } quedan.delete(m); r.push(m); a = m; }
  for (let mejora = true, v = 0; mejora && v < 40; v++) {
    mejora = false;
    for (let i = 1; i < r.length - 1; i++) for (let j = i + 1; j < r.length; j++) {
      const sig = r[j + 1];
      if (dist(r[i - 1], r[j]) + (sig ? dist(r[i], sig) : 0) < dist(r[i - 1], r[i]) + (sig ? dist(r[j], sig) : 0) - 1e-6) { r.splice(i, j - i + 1, ...r.slice(i, j + 1).reverse()); mejora = true; }
    }
  }
  return r;
}
function crearRuta() {
  const c = mapa.getCenter(), centro = { x: c.lng, y: -c.lat };
  const l = candidatos().sort((a, b) => dist(a, centro) - dist(b, centro)).slice(0, MAX_RUTA);
  if (!l.length) return;
  S.ruta = ordenar(l, sel && sel.cat ? sel : l[0]).map(p => p.i);
  jugar();
}
function jugar() {
  S.jugando = true; S.pestana = "ruta"; cerrarFicha(); quitarBusqueda(); actualizar();
  $("panel").classList.remove("abierto");
  encuadrar(S.ruta.map(i => porId.get(i)));
}
const parada = () => S.ruta.map(i => porId.get(i)).find(p => !S.hallados.has(p.i));
function hecho() { // marca la parada y enseña la siguiente
  const p = parada();
  if (!p) return;
  cerrarFicha(); marcar([p], true);
  const s = parada();
  s ? volarA(s, 5) : 0;
  avisar(`«${p.n}» hecho.`, () => marcar([p], false));
}
function saltar() { const p = parada(); S.ruta = [...S.ruta.filter(i => i !== p.i), p.i]; cerrarFicha(); actualizar(); const s = parada(); if (s) volarA(s, 5); }
function pintarJuego() {
  const J = $("jugar");
  J.hidden = !S.jugando || !S.ruta.length;
  document.body.classList.toggle("jugando", !J.hidden);
  if (J.hidden) return;
  const p = parada(), n = S.ruta.filter(i => S.hallados.has(i)).length;
  const cerrar = h("button", { class: "icono cerrar", "aria-label": "Salir de la ruta guiada", onclick: () => { S.jugando = false; actualizar(); } }, "✕");
  if (!p) return J.replaceChildren(h("div", { class: "que" }, h("h2", null, "Ruta terminada"), h("p", null, S.ruta.length === 1 ? "Has hecho la única parada." : `Has hecho las ${S.ruta.length} paradas.`)),
    h("div", { class: "hacer" }, h("button", { class: "principal", onclick: () => { S.ruta = []; S.jugando = false; S.pestana = "plan"; actualizar(); } }, "Elegir otra")), cerrar);
  const i = S.ruta.indexOf(p.i), antes = i > 0 ? porId.get(S.ruta[i - 1]) : null;
  J.replaceChildren(
    p.p ? h("button", { class: "ver", "aria-label": "Ampliar la foto", onclick: () => verFoto(p) }, h("img", { src: foto(p), alt: "" })) : "",
    h("div", { class: "que" }, h("p", null, `${n + 1} de ${S.ruta.length} · ${p.cat.n}`), h("h2", null, p.n),
      h("p", { class: "pista" }, p.d || (p.r ? "Con hacer el salto basta: el desafío extra no cuenta para el 100 %." : lugar(p))),
      antes ? h("p", null, dist(antes, p) * METROS < 15 ? "Está en el mismo sitio que la anterior." : `A ${metros(dist(antes, p))} ${rumbo(antes, p)} de la anterior.`) : null),
    h("div", { class: "hacer" }, h("button", { class: "principal", onclick: hecho }, "Hecho y siguiente"),
      h("div", null, h("button", { onclick: () => volarA(p, 5) }, "Centrar"), h("button", { onclick: () => abrirCalle(p) }, "A pie de calle"), h("button", { onclick: saltar }, "Saltar"))), cerrar);
}
function pintarRuta() {
  const r = S.ruta.map(i => porId.get(i)), cont = $("p-ruta");
  if (!r.length) {
    return cont.replaceChildren(h("div", { class: "vacio" },
      h("p", null, "Todavía no tienes ninguna ruta."),
      h("p", null, "En «Plan 100 %» te preparo una con lo que te falta. O elige categorías en «Explorar», acerca el mapa y crea una con lo que tienes en pantalla."),
      h("div", { class: "botones" }, h("button", { class: "principal", onclick: () => { S.pestana = "plan"; pintarPanel(); guardar(); } }, "Ir al plan"),
        h("button", { onclick: () => candidatos().length ? crearRuta() : avisar("No hay nada por encontrar en pantalla.") }, "Crear con lo que veo"))));
  }
  const sig = parada();
  cont.replaceChildren(
    h("div", { class: "cabeza" }, h("p", null, r.length === 1 ? "1 parada" : `${r.length} paradas, ${metros(largo(r))} en línea recta`)),
    h("div", { class: "botones" },
      sig && !S.jugando ? h("button", { class: "principal", onclick: () => { S.jugando = true; actualizar(); volarA(sig, 5); } }, "Seguir la ruta") : null,
      h("button", { onclick: () => { const antes = S.ruta; S.ruta = []; S.jugando = false; actualizar(); avisar("Ruta borrada.", () => { S.ruta = antes; actualizar(); }); } }, "Borrar ruta")),
    ...r.map((p, i) => fila(p, h("span", { class: "num" }, i + 1), i ? `${p.cat.n} · a ${metros(dist(p, r[i - 1]))}` : `${p.cat.n} · ${lugar(p)}`)));
}

/* ------------------------------------------------------------ foto grande */
const V = $("visor");
let vz = { z: 1, x: 0, y: 0 };
function verFoto(p) {
  const l = (S.jugando ? S.ruta.map(i => porId.get(i)) : visibles).filter(x => x.p), i = l.indexOf(p), ir = d => l.length > 1 && verFoto(l[(Math.max(i, 0) + d + l.length) % l.length]);
  const hecho = S.hallados.has(p.i);
  const im = h("img", { src: foto(p), alt: `Captura de ${p.n}`, draggable: false });
  const poner = () => { im.style.transform = `translate(${vz.x}px,${vz.y}px) scale(${vz.z})`; im.style.cursor = vz.z > 1 ? "grab" : "zoom-in"; };
  const zoom = f => { vz.z = Math.max(1, Math.min(5, vz.z * f)); if (vz.z === 1) vz.x = vz.y = 0; poner(); };
  vz = { z: 1, x: 0, y: 0 };
  const marco = h("div", { class: "marco", onwheel: e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, im);
  let ini = null, movido = false;
  im.onpointerdown = e => { ini = { x: e.clientX - vz.x, y: e.clientY - vz.y, a: e.clientX, b: e.clientY }; movido = false; im.setPointerCapture(e.pointerId); };
  im.onpointermove = e => { if (!ini) return; if (Math.hypot(e.clientX - ini.a, e.clientY - ini.b) > 4) movido = true; if (vz.z > 1 && movido) { vz.x = e.clientX - ini.x; vz.y = e.clientY - ini.y; poner(); } };
  im.onpointerup = () => { ini = null; if (!movido) zoom(vz.z > 1 ? 0 : 2.2); };
  V.replaceChildren(marco,
    h("div", { class: "pie" }, h("div", null, h("h2", null, p.n), h("p", null, p.d || p.r || `${p.cat.n} · ${lugar(p)}`)),
      h("div", { class: "botones" },
        l.length > 1 ? h("button", { onclick: () => ir(-1) }, "Anterior") : null, l.length > 1 ? h("button", { onclick: () => ir(1) }, "Siguiente") : null,
        p.marca ? h("button", { class: hecho ? "encontrado" : "principal", onclick: () => { marcar([p], !hecho); verFoto(p); } }, hecho ? "✓ Encontrado" : "Marcar como encontrado") : null)),
    h("button", { class: "icono cerrar", "aria-label": "Cerrar la foto", onclick: () => V.close() }, "✕"));
  V.onkeydown = e => { if (e.key === "ArrowRight") ir(1); else if (e.key === "ArrowLeft") ir(-1); else if (e.key === "+") zoom(1.4); else if (e.key === "-") zoom(1 / 1.4); };
  if (!V.open) V.showModal();
}
V.onclick = e => { if (e.target === V || e.target.className === "marco") V.close(); };

/* ----------------------------------------------------------- pie de calle */
let cargando = null;
const guion = src => new Promise((ok, mal) => document.head.append(h("script", { src, onload: ok, onerror: () => mal(new Error(src)) })));
async function abrirCalle(p) {
  const c = mapa.getCenter(), d = p || (sel?.cat ? sel : { x: c.lng, y: -c.lat });
  $("cargando").hidden = false;
  try {
    await (cargando ||= Promise.all(["calle/edificios.js", "calle/calles.js", "js/calle.js"].map(guion)));
    window.PieDeCalle.abrir(d.x, d.y, { S, puntos, visibles: () => visibles, foto, verFoto, marcar, necesario, ruta: () => S.ruta.map(i => porId.get(i)), parada, metros, iconoHTML, h, luz: () => $("luz").click(),
      alSalir: (x, y) => { mapa.setView([-y, x], Math.max(mapa.getZoom(), 5), { animate: false }); $("mapa").focus({ preventScroll: true }); }, elegir });
  } catch (e) { console.error(e); cargando = null; avisar("No se ha podido abrir la vista a pie de calle. Recarga la página y prueba otra vez."); }
  $("cargando").hidden = true;
}

/* ----------------------------------------------------------------- lo mío */
const COLORES = ["#ff4f8b", "#ffc83d", "#3ddc97", "#4aa8ff", "#a67bff", "#f6f0fa"];
function pintarMio() {
  const conNota = Object.keys(S.notas).map(i => porId.get(i)).filter(Boolean);
  $("p-mio").replaceChildren(
    h("h2", null, "Mis marcadores"),
    ...(S.mios.length ? S.mios.map(m => h("div", { class: "fila" }, h("button", { class: "ir", onclick: () => { elegir(m, true); $("panel").classList.remove("abierto"); } }, h("i", { class: "num", style: `background:${m.color}` }), h("span", null, h("b", null, m.n)))))
      : [h("p", null, "Pulsa «Añadir marcador» encima del mapa para guardar un sitio tuyo.")]),
    h("h2", null, "Mis notas"),
    ...(conNota.length ? conNota.map(p => fila(p, null, S.notas[p.i])) : [h("p", null, "Puedes escribir una nota en la ficha de cualquier punto.")]),
    h("h2", null, "Copia de seguridad"),
    h("p", null, "El progreso se guarda solo en este navegador. Descarga una copia de vez en cuando, o para pasarlo a otro."),
    h("div", { class: "botones" }, h("button", { onclick: exportar }, "Descargar copia"), h("button", { onclick: importar }, "Cargar copia"),
      h("button", { onclick: () => confirmar("¿Borrar todo el progreso?", `Se desmarcan los ${nf.format(S.hallados.size)} encontrados. Tus notas y marcadores se quedan.`, "Borrar progreso", () => { const antes = S.hallados; S.hallados = new Set(); refrescar(); avisar("Progreso borrado.", () => { S.hallados = antes; refrescar(); }); }) }, "Borrar progreso")),
    h("h2", null, "Teclas"),
    h("dl", null, ...[["Clic dcho.", "Marcar un punto del mapa al momento"], ["Espacio", "Hecho y siguiente, en una ruta"], ["F", "Marcar el punto abierto"], ["N", "Siguiente más cercano"], ["C", "Bajar a pie de calle"], ["/", "Buscar"], ["H", "Ocultar encontrados"], ["Esc", "Cerrar"]].flatMap(([a, b]) => [h("dt", null, a), h("dd", null, b)])),
    h("h2", null, "De dónde salen los datos"),
    h("p", null, "Puntos, mapa y fotos de ", h("a", { href: "https://github.com/fbritoferreira/gta6", target: "_blank", rel: "noopener" }, "Open GTA 6 Map"), " (CC BY 4.0), adaptados para esta página. Los marca la comunidad, así que alguno puede estar repetido o mal colocado. Las pistas pueden contener spoilers. GTA es de Rockstar Games."));
}
function exportar() {
  const u = URL.createObjectURL(new Blob([JSON.stringify({ app: CLAVE, ...volcar() })], { type: "application/json" }));
  const d = new Date(), f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  h("a", { href: u, download: `mapa-gta6-copia-${f}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
function importar() {
  const e = h("input", { type: "file", accept: ".json,application/json" });
  e.onchange = async () => {
    let d = null;
    try { d = JSON.parse(await e.files[0].text()); } catch { /* se avisa abajo */ }
    if (!d || d.app !== CLAVE) return avisar("Ese archivo no es una copia de este mapa. Elige uno que empiece por «mapa-gta6-copia».");
    const n = Array.isArray(d.hallados) ? d.hallados.length : 0;
    confirmar("¿Cargar esta copia?", `Tiene ${nf.format(n)} encontrados y sustituye a lo que hay ahora (${nf.format(S.hallados.size)}).`, "Cargar copia", () => {
      const antes = volcar(), poner = x => { aplicar(x); cerrarFicha(); ponerLuz(); refrescar(); };
      poner(d); avisar("Copia cargada.", () => poner(antes));
    });
  };
  e.click();
}

/* ------------------------------------------------------------------ ficha */
function elegir(p, volar) {
  sel = p;
  pintarFicha(); $("ficha").scrollTop = 0;
  if (volar) volarA(p);
  pintar(); pintarPanel();
}
function cerrarFicha() { if (!sel) return; sel = null; $("ficha").hidden = true; document.body.classList.remove("con-ficha"); pintar(); pintarPanel(); }

const RUMBOS = ["al este", "al sureste", "al sur", "al suroeste", "al oeste", "al noroeste", "al norte", "al noreste"];
const rumbo = (a, b) => RUMBOS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];

function pintarFicha() {
  const p = sel, F = $("ficha");
  F.hidden = false; document.body.classList.add("con-ficha");
  const cerrar = h("button", { class: "icono cerrar", "aria-label": "Cerrar la ficha", onclick: cerrarFicha }, "✕");
  if (p.color) {
    return F.replaceChildren(h("div", { class: "dentro sinfoto" }, h("div", null, h("p", { class: "tipo" }, "Marcador mío"), h("h2", null, p.n)),
      h("div", { class: "botones" }, h("button", { onclick: () => dialogoMarcador(p) }, "Editar"),
        h("button", { onclick: () => { const antes = S.mios; S.mios = S.mios.filter(m => m !== p); cerrarFicha(); actualizar(); avisar("Marcador borrado.", () => { S.mios = antes; actualizar(); }); } }, "Borrar marcador"))), cerrar);
  }
  const hecho = S.hallados.has(p.i), enRuta = S.ruta.includes(p.i);
  const cerca = puntos.filter(o => o !== p && o.marca && !S.hallados.has(o.i)).map(o => [dist(o, p), o]).sort((a, b) => a[0] - b[0]).slice(0, 5);
  const nota = h("textarea", { id: "nota", placeholder: "Por ejemplo: mejor con moto", oninput: e => { const v = e.target.value; v.trim() ? S.notas[p.i] = v : delete S.notas[p.i]; guardar(); } });
  nota.value = S.notas[p.i] || "";
  F.replaceChildren(
    p.p ? h("button", { class: "foto", "aria-label": "Ampliar la foto", onclick: () => verFoto(p) }, h("img", { src: foto(p), alt: `Captura de ${p.n}`, onerror: e => e.target.parentNode.remove() }), h("span", null, "Ampliar")) : "",
    h("div", { class: "dentro" + (p.p ? "" : " sinfoto") },
      h("div", null,
        h("p", { class: "tipo" }, iconoHTML(p.cat), p.cat.n),
        h("h2", null, p.n),
        h("p", { class: "donde" }, (p.a && p.z >= 0 && !p.a.includes(zonas[p.z].n) ? `${p.a}, ${zonas[p.z].n}` : lugar(p)) + (p.u ? " · Solo Ultimate Edition" : "")),
        p.o ? h("p", { class: "donde" }, `En inglés: ${p.o}`) : null),
      p.marca ? h("div", { class: "dos" },
        h("button", { class: hecho ? "encontrado" : "principal", "aria-pressed": String(hecho), onclick: () => marcar([p], !hecho) }, hecho ? "✓ Encontrado" : "Marcar como encontrado"),
        h("button", { onclick: () => { if (!hecho) marcar([p], true); siguiente(); } }, hecho ? "Ir al siguiente" : "Marcar y siguiente"),
        h("button", { onclick: () => abrirCalle(p) }, "A pie de calle")) : h("div", { class: "dos" }, h("button", { onclick: () => abrirCalle(p) }, "A pie de calle")),
      p.objs ? p.objs.map(o => { const c = progreso(), v = c.v[o.k]; return h("p", { class: "cuenta100" + (c.listo(o) ? " ya" : "") }, h("b", null, o.n), c.listo(o) ? "Ya lo tienes para el 100 %. Este no hace falta."
        : o.tipo === "cartas" && !c.elegidas.has(p.cat) && c.col.get(p.cat) < p.cat.tam ? "Esta colección no te hace falta para el 100 %." : `${cifra(o, v)} de ${cifra(o, o.pide)} para el 100 %.`); })
        : p.marca ? h("p", { class: "cuenta100 ya" }, "No cuenta para el 100 %.") : null,
      p.r ? h("p", { class: "reto" }, h("b", null, "Desafío extra (no hace falta para el 100 %)"), p.r) : null,
      p.d ? h("p", null, p.d) : null,
      p.f ? h("dl", null, ...p.f.flatMap(([a, b]) => [h("dt", null, a), h("dd", null, b)])) : null,
      p.v ? h("dl", null, h("dt", null, "En la vida real"), h("dd", null, p.v)) : null,
      h("div", { class: "botones" },
        h("button", { onclick: () => { S.ruta = enRuta ? S.ruta.filter(i => i !== p.i) : [...S.ruta, p.i]; actualizar(); pintarFicha(); } }, enRuta ? "Quitar de la ruta" : "Añadir a la ruta")),
      h("div", { class: "nota" }, h("label", { for: "nota" }, "Mi nota"), nota),
      cerca.length ? h("div", null, h("h3", null, "Cerca de aquí"), ...cerca.map(([d, o]) => fila(o, null, `${o.cat.n} · ${d * METROS < 5 ? "aquí mismo" : `${metros(d)} ${rumbo(p, o)}`}`))) : null),
    cerrar);
}
/** Al siguiente de la misma categoría que falte por encontrar; dentro de la zona elegida, si hay una. */
function siguiente() {
  if (!sel?.cat) return;
  const l = sel.cat.puntos.filter(p => p !== sel && !S.hallados.has(p.i) && enZona(p));
  if (!l.length) return avisar(`No queda nada por encontrar en ${sel.cat.n}${S.zona ? " en esta zona" : ""}.`);
  elegir(l.reduce((a, b) => dist(b, sel) < dist(a, sel) ? b : a), true);
}
function refrescar() { actualizar(); if (sel) pintarFicha(); }
function marcar(l, si) {
  const antes = new Set(S.hallados);
  l.forEach(p => si ? S.hallados.add(p.i) : S.hallados.delete(p.i));
  refrescar();
  if (l.length > 1) avisar(`${nf.format(l.length)} marcados como encontrados.`, () => { S.hallados = antes; refrescar(); });
}

/* ------------------------------------------------------- avisos y diálogos */
let reloj;
function avisar(t, deshacer) {
  clearTimeout(reloj);
  $("aviso").replaceChildren(t, deshacer ? h("button", { onclick: () => { $("aviso").hidden = true; deshacer(); } }, "Deshacer") : "");
  $("aviso").hidden = false;
  reloj = setTimeout(() => { $("aviso").hidden = true; }, deshacer ? 9000 : 5000);
}
const D = $("dialogo");
function confirmar(titulo, texto, si, fn) {
  D.replaceChildren(h("h2", null, titulo), h("p", null, texto), h("div", { class: "botones" },
    h("button", { onclick: () => D.close() }, "Cancelar"), h("button", { class: "principal", onclick: () => { D.close(); fn(); } }, si)));
  D.showModal();
}
function dialogoMarcador(m) {
  const nuevo = !m.i, nombre = h("input", { type: "text", id: "m-n", maxlength: "80", required: true, value: m.n || "" });
  D.replaceChildren(h("form", { onsubmit: e => {
    e.preventDefault();
    if (!nombre.value.trim()) return nombre.focus();
    m.n = nombre.value.trim(); m.color = e.target.elements.color.value;
    if (nuevo) { m.i = "mio-" + Date.now(); S.mios = [...S.mios, m]; }
    D.close(); actualizar(); elegir(m);
  } }, h("h2", null, nuevo ? "Nuevo marcador" : "Editar marcador"), h("label", { for: "m-n" }, "Nombre"), nombre,
    h("p", { style: "margin:14px 0 7px" }, "Color"),
    h("div", { class: "colores" }, COLORES.map((c, i) => h("label", null, h("input", { type: "radio", name: "color", value: c, class: "oculto", checked: c === (m.color || COLORES[0]), "aria-label": ["Rosa", "Amarillo", "Verde", "Azul", "Violeta", "Blanco"][i] }), h("i", { style: `background:${c}` })))),
    h("div", { class: "botones" }, h("button", { type: "button", onclick: () => D.close() }, "Cancelar"), h("button", { class: "principal" }, "Guardar marcador"))));
  D.showModal(); nombre.focus();
}
function colocar(si) {
  colocando = si; $("mapa").classList.toggle("colocando", si);
  $("nuevo").textContent = si ? "Cancelar" : "Añadir marcador";
  if (si) avisar("Pulsa en el mapa donde quieras ponerlo."); else $("aviso").hidden = true;
}
function encuadrar(l) {
  if (!l.length) return;
  const abajo = S.jugando ? $("jugar").offsetHeight + 70 : 60, estrecho = innerWidth <= 760;
  mapa.fitBounds(L.latLngBounds(l.map(ll)), { maxZoom: 5, paddingTopLeft: estrecho ? [40, 150] : [60, 60], paddingBottomRight: [sel && !estrecho ? 414 : estrecho ? 40 : 60, abajo] });
}

/* --------------------------------------------------------------- arranque */
cargar();
$("zona").append(h("option", { value: "" }, "Todas las zonas"), ...zonas.map(z => z.n).sort().map(n => h("option", { value: n }, n)), h("option", { value: "fuera" }, "Fuera de las ciudades"));
$("zona").onchange = e => { S.zona = e.target.value; limite = 150; actualizar(); S.zona ? encuadrar(visibles) : 0; };
$("ocultar").onchange = e => { S.ocultar = e.target.checked; actualizar(); };
PESTANAS.forEach((t, i) => {
  $("t-" + t).onclick = () => { if (resultados) { quitarBusqueda(); filtrar(); pintar(); } S.pestana = t; $("cuerpo").scrollTop = 0; pintarPanel(); guardar(); };
  $("t-" + t).onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const b = $("t-" + PESTANAS[(i + d + 4) % 4]); b.click(); b.focus(); } };
});
for (const t of ["cats", "lista"]) $("v-" + t).onclick = () => { if (resultados && t === "cats") { quitarBusqueda(); filtrar(); pintar(); } S.pestana = t; $("cuerpo").scrollTop = 0; pintarPanel(); guardar(); };
$("calle").onclick = () => abrirCalle();
let espera;
$("q").oninput = e => {
  clearTimeout(espera);
  espera = setTimeout(() => { q = e.target.value; resultados = buscar(q); limite = 150; $("cuerpo").scrollTop = 0; actualizar(); if (resultados?.length) encuadrar(visibles); }, 160);
};
$("q").onkeydown = e => {
  if (e.key === "Enter" && resultados?.length && visibles.length) { elegir(visibles[0], true); $("panel").classList.remove("abierto"); }
  if (e.key === "Escape") { e.stopPropagation(); quitarBusqueda(); actualizar(); e.target.blur(); }
};
$("luz").onclick = () => { S.noche = !S.noche; ponerLuz(); guardar(); };
$("nuevo").onclick = () => colocar(!colocando);
$("entero").onclick = () => mapa.fitBounds(ENTERO);
$("mas").onclick = () => mapa.zoomIn(1);
$("menos").onclick = () => mapa.zoomOut(1);
$("abrir-panel").onclick = () => $("panel").classList.add("abierto");
$("cerrar-panel").onclick = () => $("panel").classList.remove("abierto");
addEventListener("keydown", e => {
  if (D.open || V.open || window.PieDeCalle?.abierta || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "checkbox") return;
  const k = e.key.toLowerCase();
  if (k === "/") { e.preventDefault(); $("panel").classList.add("abierto"); $("q").focus(); }
  else if (k === "f" && sel?.marca) marcar([sel], !S.hallados.has(sel.i));
  else if (k === " " && S.jugando && parada() && !(e.target.closest?.("button,label,summary"))) { e.preventDefault(); hecho(); }
  else if (k === "c") abrirCalle();
  else if (k === "n") siguiente();
  else if (k === "h") { S.ocultar = !S.ocultar; actualizar(); }
  else if (k === "escape") colocando ? colocar(false) : cerrarFicha();
});
// Si el mapa está abierto en dos pestañas, que una no pise lo que marca la otra
addEventListener("storage", e => { if (e.key === CLAVE && e.newValue) { const v = S.vista; cargar(); S.vista = v; filtrar(); pintar(); pintarPanel(); } });

ponerLuz();
S.vista ? mapa.setView([-S.vista.y, S.vista.x], S.vista.z) : mapa.fitBounds(ENTERO);
// Barrios y pueblos: el centro de los puntos que los nombran
const BARRIOS = [...zonas.map(z => ({ ...z, desde: -9 }))];
{
  const g = new Map();
  for (const p of puntos) {
    const a = (p.a || "").split(", "), n = a.length > 1 ? a[a.length - 2] : a[0];
    if (n && !/\d|County|Leonida|\b(Ave|Blvd|St|Dr|Cir|Cswy|Hwy)\b/.test(n) && !zonas.some(z => z.n === n)) (g.get(n) || g.set(n, []).get(n)).push(p);
  }
  const med = l => l.sort((a, b) => a - b)[l.length >> 1];
  for (const [n, l] of g) if (l.length > 1) BARRIOS.push({ n, x: med(l.map(p => p.x)), y: med(l.map(p => p.y)), desde: 3 });
}
const rotulos = BARRIOS.map(z => L.marker(ll(z), { icon: L.divIcon({ className: "zona" + (z.desde > 0 ? " barrio" : ""), html: h("span", null, z.n), iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(mapa));
function rotular() { // de lejos, quita los nombres que se pisarían
  const puestos = [];
  BARRIOS.forEach((z, i) => {
    const o = mapa.project(ll(z)), w = z.n.length * 4.2 + 6;
    const libre = mapa.getZoom() >= z.desde && !puestos.some(a => Math.abs(a.y - o.y) < 20 && Math.abs(a.x - o.x) < a.w + w);
    if (libre) puestos.push({ x: o.x, y: o.y, w });
    rotulos[i].setOpacity(libre ? 1 : 0);
  });
}
rotular(); mapa.on("zoomend", rotular);
filtrar();
capa.addTo(mapa);
pintarPanel();
escala();
new ResizeObserver(() => mapa.invalidateSize()).observe($("mapa"));
})();
