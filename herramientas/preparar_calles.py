#!/usr/bin/env python3
"""Prepara calle/calles.js (calles, vías y escudos de carretera) para la vista a pie de calle.
Uso: python3 -I herramientas/preparar_calles.py CARPETA_CON_roads.json_rails.json_routes.json"""
import json, os, sys
O = os.path.abspath(sys.argv[1]); AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
leer = lambda n: json.load(open(os.path.join(O, n + ".json"), encoding="utf-8"))
def simple(p, e=.8):  # Douglas-Peucker en metros
    usa, pila = {0, len(p) - 1}, [(0, len(p) - 1)]
    while pila:
        a, b = pila.pop(); (ax, ay), (bx, by) = p[a], p[b]; l = max(((bx-ax)**2 + (by-ay)**2) ** .5, 1e-9); d, k = 0, -1
        for i in range(a + 1, b):
            x, y = p[i]; v = abs((bx-ax)*(ay-y) - (ax-x)*(by-ay)) / l if l > 1e-6 else ((x-ax)**2 + (y-ay)**2) ** .5
            if v > d: d, k = v, i
        if d > e: usa.add(k); pila += [(a, k), (k, b)]
    return [p[i] for i in sorted(usa)]
T = ["highway", "main", "street", "minor"]
def linea(f, t):
    p = simple([(x * 32, y * 32) for x, y in f["geometry"]["coordinates"]])
    return [t] + [round(v) for q in p for v in q]
C = [linea(f, T.index(f["properties"]["kind"])) for f in leer("roads")["features"]] + [linea(f, 4) for f in leer("rails")["features"]]
os.makedirs(os.path.join(AQUI, "calle"), exist_ok=True)
with open(os.path.join(AQUI, "calle", "calles.js"), "w", encoding="utf-8") as s:
    s.write("// Open GTA 6 Map, CC BY 4.0. Cada calle: tipo (0 autopista, 1 avenida, 2 calle, 3 camino, 4 tren) y metros x,y…\n")
    s.write("window.CALLES=" + json.dumps(C, separators=(",", ":")) + ";\n")
with open(os.path.join(AQUI, "datos", "escudos.js"), "w", encoding="utf-8") as s:
    s.write("window.ESCUDOS=" + json.dumps([[r["ref"], r["x"], r["y"]] for r in leer("routes")], ensure_ascii=False) + ";\n")
print(len(C), "líneas,", sum(len(c) // 2 for c in C), "vértices")
