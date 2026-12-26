#!/usr/bin/env python3
"""Convierte los datos de Open GTA 6 Map en datos/datos.js para esta página.

Uso:  python3 -I herramientas/preparar_datos.py CARPETA_DEL_PROYECTO_DESCOMPRIMIDO

Copia también el mapa, las fotos y los iconos. No toca el progreso: se guarda en el
navegador con el identificador de cada punto, que no cambia entre versiones.
"""
import collections, json, math, os, re, shutil, sys

ORIGEN = os.path.join(os.path.abspath(sys.argv[1]), "public")
AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def leer(nombre):
    with open(os.path.join(ORIGEN, "data", nombre), encoding="utf-8") as f:
        return json.load(f)

# ---------------------------------------------------------------- categorías
# grupo: (nombre, color, ¿se marca como encontrado?)
GRUPOS = [
    ("dinero", "Atracos y dinero", "#3ddc97", 1),
    ("actividades", "Actividades", "#ff4f8b", 1),
    ("coleccionables", "Coleccionables", "#ffc83d", 1),
    ("cartas", "Cartas coleccionables", "#ff8a3d", 1),
    ("vehiculos", "Vehículos", "#4aa8ff", 1),
    ("armas", "Armas y ropa", "#a67bff", 1),
    ("secretos", "Secretos", "#2fe0d0", 1),
    ("tiendas", "Tiendas y servicios", "#d9b48f", 0),
    ("comida", "Comida y bebida", "#e58f7b", 0),
    ("transporte", "Transporte", "#8fa6c4", 0),
    ("lugares", "Lugares", "#c9cfdc", 0),
]
# clave: (grupo, nombre, chincheta, icono de reserva, cuenta para el 100 %, tipos originales)
CATS = {
    "bancos": ("dinero", "Bancos", "bank", "bank", 1, ["Bank"]),
    "smash": ("dinero", "Smash 'n' Grabs", "smash-n-grab", "smash", 1, ["Smash 'n' Grab"]),
    "atracables": ("dinero", "Tiendas para atracar", "convenience-store", "store", 1, ["Convenience store", "Liquor store"]),
    "cajas": ("dinero", "Cajas fuertes", "safe", "safe", 0, ["Safe"]),
    "remolcables": ("dinero", "Cajeros remolcables", "towable-atm", "towatm", 0, ["Towable ATM"]),
    "bandas": ("dinero", "Operaciones de bandas", "gang-operation", "gang", 1, ["Gang operation", "Gang compound"]),
    "kitty": ("dinero", "Laboratorios de Kitty Litter", "kitty-litter-lab", "kittylab", 0, ["Kitty Litter Lab"]),
    "prestamos": ("dinero", "Préstamos rápidos", "payday-loan", "payday", 1, ["Payday loan"]),
    "peristas": ("dinero", "Peristas", "fence", "fence", 1, ["Fence"]),

    "saltos": ("actividades", "Saltos acrobáticos", "stunt-jump", "stunt", 1, ["Stunt jump"]),
    "puentes": ("actividades", "Bajo el puente", "under-the-bridge", "bridge", 1, ["Under the bridge"]),
    "canto": ("actividades", "Vuelos de canto", "knife-flight", "knife", 1, ["Knife flight"]),
    "base": ("actividades", "Saltos BASE", "base-jump", "basejump", 1, ["BASE jump"]),
    "paracaidas": ("actividades", "Paracaidismo", "base-jump", "basejump", 1, ["Parachuting"]),
    "carreras": ("actividades", "Carreras", "race", "race", 1, ["Race"]),
    "drones": ("actividades", "Carreras de drones", "drone-race", "drone", 1, ["Drone race"]),
    "baloncesto": ("actividades", "Baloncesto", "basketball", "hoop", 1, ["Basketball hoop"]),
    "billar": ("actividades", "Billar", "pool", "arcade", 1, ["Pool"]),
    "recreativas": ("actividades", "Máquinas recreativas", "arcade", "arcade", 1, ["Arcade"]),
    "minigolf": ("actividades", "Minigolf", "mini-golf", "arcade", 1, ["Mini golf"]),
    "golf": ("actividades", "Golf", "golf", "leisure", 0, ["Golf"]),
    "tiro": ("actividades", "Campos de tiro", "shooting-range", "range", 1, ["Shooting range"]),
    "gimnasio": ("actividades", "Gimnasios", "gym", "leisure", 0, ["Gym"]),
    "meditacion": ("actividades", "Meditaciones", None, "meditation", 1, ["Meditation spot"]),
    "pesca": ("actividades", "Zonas de pesca", "fishing", "fishing", 0, ["Fishing spot"]),
    "caza": ("actividades", "Caza", "hunting", "hunting", 0, ["Hunting"]),
    "bret": ("actividades", "Encargos de caza de Bret", None, "bret", 1, ["Target deck"]),
    "secundarias": ("actividades", "Misiones secundarias", None, "other", 0, ["Side Mission"]),
    "eventos": ("actividades", "Eventos aleatorios", "random-event", "event", 0, ["Random event"]),

    "paquetes": ("coleccionables", "Paquetes ocultos", "hidden-package", "package", 0, ["Hidden package"]),
    "flamencos": ("coleccionables", "Flamencos de cocaína", None, "flamingo", 1, ["Cocaine Flamingo"]),
    "amarillas": ("coleccionables", "Cajas amarillas", "yellow-loot-box", "loot", 0, ["Yellow Loot Box"]),
    "scoop": ("coleccionables", "Contenedores SCOOP", "scoop-container", "scoop", 0, ["Scoop Container"]),
    "meteoritos": ("coleccionables", "Meteoritos", "meteorite", "meteorite", 0, ["Meteorite"]),
    "doblones": ("coleccionables", "Doblones", None, "doubloon", 0, ["Doubloon"]),
    "tesoros": ("coleccionables", "Tesoros de Kenton", "treasure", "treasure", 1, ["Treasure"]),
    "naufragios": ("coleccionables", "Puntos de buceo", None, "underwater", 0, ["Shipwreck"]),
    "submarinos": ("coleccionables", "Descubrimientos submarinos", None, "underwater", 1, ["Underwater discovery"]),
    "relojes": ("coleccionables", "Relojes de lujo", "luxury-watch", "watch", 0, ["Luxury Watch"]),
    "botellas": ("coleccionables", "Mensajes en una botella", "message-bottle", "bottle", 0, ["Message in a bottle"]),
    "listas": ("coleccionables", "Listas de reproducción", "playlist", "playlist", 1, ["Unique playlist"]),
    "intercambio": ("coleccionables", "Intercambios de libros", "book-swap", "bookswap", 1, ["Book swap"]),
    "revistas": ("coleccionables", "Revistas y libros", "magazine", "magazine", 1, ["Magazine"]),
    "comics": ("coleccionables", "Cómics", "magazine", "magazine", 1, ["Comics"]),
    "estilos": ("coleccionables", "Revistas de estilo", "magazine", "magazine", 1, ["Lucia's Magazine Style", "Jason's Magazine Style"]),
    "revtatuajes": ("coleccionables", "Revistas de tatuajes", "magazine", "magazine", 1, ["Magazine Tattoo"]),
    "ahol": ("coleccionables", "Arte urbano de Ahol", "ahol-street-art", "streetart", 0, ["Ahol Street Art"]),
    "murales": ("coleccionables", "Murales 1010", "mural", "mural", 0, ["1010 mural"]),
    "wcuriosidades": ("coleccionables", "WAiNK: curiosidades", "waink-curiosity", "waink", 1, ["WAiNK curiosity"]),
    "wesculturas": ("coleccionables", "WAiNK: esculturas", "waink-sculpture", "waink", 1, ["WAiNK sculpture"]),
    "wlugares": ("coleccionables", "WAiNK: lugares emblemáticos", "waink-landmark", "waink", 1, ["WAiNK landmark"]),
    "wnoflusher": ("coleccionables", "WAiNK: marcas NoFlusher", "waink-noflusher", "waink", 0, ["Waink Noflusher"]),

    "destacados": ("vehiculos", "Vehículos destacados", "standout-vehicle", "vehicle", 1, ["Standout vehicle"]),
    "encargos": ("vehiculos", "Encargos de vehículos", "vehicle-request", "vehicle", 1, ["Vehicle request"]),
    "aparicion": ("vehiculos", "Vehículos que aparecen aquí", "vehicle-spawn", "vehicle", 0, ["Vehicle spawn"]),
    "wyman": ("vehiculos", "Coches de Wyman", "wyman-car", "vehicle", 0, ["Wyman Car"]),
    "quedadas": ("vehiculos", "Quedadas de coches", "car-meet", "vehicle", 0, ["Car Meet"]),

    "unicas": ("armas", "Armas únicas", "weapon-spawn", "weapon", 1, ["Unique Weapon"]),
    "armas": ("armas", "Armas para recoger", "weapon-spawn", "weapon", 1, ["Weapon pickup"]),
    "chalecos": ("armas", "Chalecos antibalas", None, "weapon", 0, ["Armor Spawn"]),
    "ropa": ("armas", "Ropa para recoger", "clothing", "clothing", 0, ["Clothing Pickups"]),

    "pascua": ("secretos", "Huevos de Pascua", "easter-egg", "easteregg", 0, ["Easter Egg"]),
    "portal": ("secretos", "Portal de Vice City", None, "easteregg", 0, ["Vice City Portal"]),
    "animales": ("secretos", "Animales", None, "nature", 0, ["Animal Spawn"]),

    "ammu": ("tiendas", "Ammu-Nation", "ammu-nation", "weapon", 0, ["Ammu-Nation"]),
    "talleres": ("tiendas", "Talleres de tuneo", None, "fence", 0, ["Mod shop"]),
    "spray": ("tiendas", "Pay 'n' Spray", "pay-n-spray", "fence", 0, ["Pay 'n' Spray"]),
    "tropa": ("tiendas", "Tiendas de ropa", "clothing", "shop", 0, ["Clothes shop", "Clothing Souvenir", "Clothing Sportswear"]),
    "zapaterias": ("tiendas", "Zapaterías", "footwear", "shop", 0, ["Shoe shop"]),
    "peluquerias": ("tiendas", "Peluquerías", "haircut", "shop", 0, ["Hair salon"]),
    "tatuajes": ("tiendas", "Estudios de tatuajes", "tattoo", "shop", 0, ["Tattoo parlour"]),
    "electronica": ("tiendas", "Electrónica y móviles", "electronics", "shop", 0, ["Electronics", "Phone Store"]),
    "concesionarios": ("tiendas", "Concesionarios", None, "vehicle", 0, ["Car Dealership"]),
    "alquiler": ("tiendas", "Alquiler de vehículos", "vehicle-rental", "vehicle", 0, ["Vehicle rental"]),
    "gasolineras": ("tiendas", "Gasolineras", "gas-station", "shop", 0, ["Gas station"]),
    "cargadores": ("tiendas", "Cargadores eléctricos", "ev-charger", "shop", 0, ["EV charger"]),
    "lavaderos": ("tiendas", "Lavaderos de coches", "car-wash", "shop", 0, ["Car wash"]),
    "cajeros": ("tiendas", "Cajeros automáticos", "atm", "shop", 0, ["ATM"]),
    "otrastiendas": ("tiendas", "Otras tiendas", None, "shop", 0, []),

    "callejera": ("comida", "Comida callejera", "street-food", "food", 0, ["Street food"]),
    "cafes": ("comida", "Cafeterías y para llevar", None, "food", 0, ["Café and takeout", "Cafe Takeout"]),
    "restaurantes": ("comida", "Restaurantes", None, "food", 0, ["Food and drink"]),
    "bares": ("comida", "Bares", "bar", "food", 0, ["Bar"]),
    "discotecas": ("comida", "Discotecas", "nightclub", "food", 0, ["Nightclub"]),

    "bus": ("transporte", "Paradas de autobús", "bus-stop", "transport", 0, ["Bus stop"]),
    "estaciones": ("transporte", "Estaciones", "public-transport", "transport", 0, ["Station"]),
    "helipuertos": ("transporte", "Helipuertos", "helipad", "transport", 0, ["Helipad"]),
    "aeropuertos": ("transporte", "Aeropuertos", None, "transport", 0, ["Airport"]),
    "puertos": ("transporte", "Puertos deportivos", "marina", "transport", 0, ["Marina"]),
    "ferris": ("transporte", "Ferris", None, "transport", 0, ["Ferry"]),
    "aparcamientos": ("transporte", "Aparcamientos", None, "transport", 0, ["Parking Garage"]),
    "otrotransporte": ("transporte", "Puentes, carreteras y más", None, "transport", 0, []),

    "refugios": ("lugares", "Pisos francos", "safehouse", "safehouse", 0, ["Safehouse"]),
    "garajes": ("lugares", "Garajes", "garage", "safehouse", 0, ["Garage"]),
    "comisarias": ("lugares", "Comisarías", "police-station", "civic", 0, ["Police station"]),
    "hospitales": ("lugares", "Hospitales", "hospital", "civic", 0, ["Hospital"]),
    "bomberos": ("lugares", "Parques de bomberos", "fire-station", "civic", 0, ["Fire station"]),
    "publicos": ("lugares", "Edificios públicos", None, "civic", 0, []),
    "hoteles": ("lugares", "Hoteles", None, "hotel", 0, []),
    "ocio": ("lugares", "Ocio y deporte", None, "leisure", 0, ["Cinema"]),
    "naturaleza": ("lugares", "Naturaleza", None, "nature", 0, []),
    "monumentos": ("lugares", "Monumentos", "landmark", "building", 0, ["Landmark"]),
    "edificios": ("lugares", "Edificios", None, "building", 0, []),
    "ciudades": ("lugares", "Ciudades y pueblos", None, "building", 0, ["City / Town"]),
}
COLECCIONES = [
    "Americas Next Top Hooker|America's Next Top Hooker", "Backyard Wrestling", "Delights|Delights Dancers",
    "Ed Comics|Ed Comics Universe", "Jack Of Hearts|Jack of Hearts Dancers", "Liberty City Penetrators",
    "Liberty City Swingers", "Liberty City Wrath", "Los Santos Corkers", "Los Santos Panic", "Los Santos Pounders",
    "Nine1nine|Nine1Nine Dancers", "Right Wing|Right Wing: America's Hero", "Legends Of Ratface|The Legends of Ratface",
    "Vice City Club De Futbol|Vice City Club de Fútbol", "Vice City Flamingos", "Vice City Manatees", "Vice City Narcos",
]
for c in COLECCIONES:
    corto, _, largo = c.partition("|")
    clave = "carta-" + re.sub(r"[^a-z0-9]+", "-", corto.lower())
    CATS[clave] = ("cartas", largo or corto, "collectible-card", "card", 1, [corto + " card"])
CATS["carta-otras"] = ("cartas", "Otras cartas", "collectible-card", "card", 0, ["Collectible card"])

POR_TIPO = {t: k for k, v in CATS.items() for t in v[5]}
# Lugares sin tipo propio: según el servicio que indica el proyecto y, si no, su clase
SERVICIO = {
    "Bus stop": "bus", "Train station": "estaciones", "Metro station": "estaciones", "Metromover station": "estaciones",
    "Airport": "aeropuertos", "Marina": "puertos", "Gas station": "gasolineras", "Gas station, Supermarket": "gasolineras",
    "Supermarket, Gas station": "gasolineras", "Gun shop": "ammu", "Hair salon": "peluquerias", "Safehouse": "refugios",
    "Fence": "peristas", "Pay 'n' Spray": "spray", "Mod shop": "talleres", "Electronics shop": "electronica",
    "Clothes shop": "tropa", "Shoe shop": "zapaterias", "Tattoo parlour": "tatuajes", "Police station": "comisarias",
    "Hospital": "hospitales", "Bar": "bares", "Nightclub": "discotecas", "Strip club": "discotecas",
    "Street vendor": "callejera", "Liquor store": "otrastiendas",
}
CLASE = {"building": "edificios", "transport": "otrotransporte", "shop": "otrastiendas", "civic": "publicos",
         "nature": "naturaleza", "leisure": "ocio", "food": "restaurantes", "hotel": "hoteles", "fence": "spray",
         "safehouse": "refugios"}

# ---------------------------------------------------------------- textos
ETIQUETAS = {"Take value", "Security", "Style", "Gang", "Inventory", "Robbery", "Unlocked", "Specialty", "Parking spots",
             "Code", "Price", "Key valuables", "Narcotics", "Jewelry", "Marked bills", "Computer password", "Set", "Missable"}
VALORES = {
    "Low": "Baja", "Medium": "Media", "High": "Alta", "Very low": "Muy poco", "Teller": "Ventanilla", "Vault": "Cámara acorazada",
    "Standard": "Normal", "Expanded": "Ampliado", "Limited": "Limitado", "Hunting": "Caza", "Independent": "Independientes",
    "Other Criminals": "Otros criminales", "Off-Road": "Todoterreno", "Racing": "Carreras", "Luxury": "Lujo", "Muscle": "Muscle",
    "Sports Bikes": "Motos deportivas", "Dirt Bikes": "Motos de cross", "Vinyl": "Vinilos", "Souvenir": "Recuerdos",
    "Sportswear": "Deportiva", "Formal": "Formal", "Beauty Salon": "Salón de belleza", "Thrift": "Segunda mano",
    "Streetwear": "Urbana", "Barber": "Barbería", "Swimwear": "Baño", "American Traditional": "Tradicional americano",
    "Black & Gray": "Negro y gris", "Final chapter": "Capítulo final",
}
def valor(etq, v):
    v = v.strip()
    m = re.match(r"^(\d+)\. A member reports the code (\d+)\.$", v)
    if m:
        return m[1] if m[1] == m[2] else f"{m[1]} (otro jugador da {m[2]})"
    if etq in ("Code", "Computer password"):
        v = v.rstrip(".")
    if etq in ("Narcotics", "Jewelry", "Marked bills") and v == "Low":
        return "Poco"
    if v in VALORES:
        return VALORES[v]
    v = re.sub(r"^(\w[\w ]+)\. A safe at the back.*", lambda m: VALORES.get(m[1], m[1]) + ". Hay una caja fuerte al fondo.", v)
    v = re.sub(r"\. A member reports the code (\d+)\.?", r" (código \1, según un jugador)", v)
    v = v.replace(". A member reports a safe in the upstairs office on the west end.", ". Según un jugador, hay otra caja fuerte en la oficina de arriba, al oeste.")
    v = v.replace(". A member reports you also need to hit the safe inside to get all key valuables.", ". Según un jugador, también hay que abrir la caja fuerte de dentro.")
    v = v.replace("only available while you head to Donnie's trailer.", "Solo mientras vas a la caravana de Donnie")
    v = v.replace(", before you escape", ", antes de escapar").replace(", a few in-game days after ", ", unos días de juego después de ")
    v = re.sub(r"\bChapter (\d)", r"Capítulo \1", v)
    return re.sub(r"\$([\d,]+)", lambda m: m[1].replace(",", ".") + " $", v)

def separar(desc):
    prosa, datos = [], []
    for parte in re.split(r";\s+", desc or ""):
        m = re.match(r"^([A-Z][A-Za-z ]+): (.+)$", parte.strip())
        if m and m[1] in ETIQUETAS:
            datos.append((m[1], m[2]))
        else:
            prosa.append(parte)
    return "; ".join(prosa).strip(), datos

def huella(s):  # FNV-1a, igual que en el proyecto: dice si la traducción sigue al día
    h = 0x811C9DC5
    u = s.encode("utf-16-le")
    for i in range(0, len(u), 2):
        h ^= u[i] | u[i + 1] << 8
        h = h * 0x01000193 & 0xFFFFFFFF
    d = ""
    while h:
        h, r = divmod(h, 36)
        d = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + d
    return d.rjust(7, "0")[-6:]

def medidas(t):
    n = lambda s: float(s.replace(".", "").replace(",", "."))
    t = re.sub(r"(\d+) ?mph", lambda m: f"{round(n(m[1]) * 1.609 / 5) * 5} km/h ({m[1]} mph)", t)
    return re.sub(r"(\d+) ?(?:ft|pies)\b", lambda m: f"{round(n(m[1]) * .3048)} m ({m[1]} pies)", t)

# ---------------------------------------------------------------- zonas
def dentro(x, y, anillo):
    k, j = False, len(anillo) - 1
    for i in range(len(anillo)):
        (a, b), (d, e) = anillo[i], anillo[j]
        if (b > y) != (e > y) and x < (d - a) * (y - b) / (e - b) + a:
            k = not k
        j = i
    return k

# ---------------------------------------------------------------- unir lugares repetidos (misma regla que el proyecto)
norm = lambda s: re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()
def palabras(*s):
    return {re.sub(r"s$", "", w) for w in norm(" ".join(x for x in s if x)).split() if len(w) > 2 and w not in ("the", "and")}

def unir(puntos, lugares):
    nombre, clase, por_id = collections.defaultdict(list), collections.defaultdict(list), {}
    for l in puntos:
        nombre[norm(l["name"])].append(l); clase[l["kind"]].append(l); por_id[l["id"]] = l
    quedan = []
    for p in lugares:
        d = lambda l: math.hypot(l["x"] - p["x"], l["y"] - p["y"])
        w = palabras(p["name"], p.get("service"))
        g = por_id.get(p.get("same_as")) \
            or min((l for l in nombre[norm(p["name"])] if d(l) < 1), key=d, default=None) \
            or next((l for l in clase[p["kind"]] if d(l) < .05), None) \
            or min((l for l in clase[p["kind"]] if d(l) < .5 and palabras(l["name"], l.get("type")) & w), key=d, default=None)
        if not g:
            quedan.append(p); continue
        g["area"] = p.get("area") or g.get("area")
        g["real_life"] = g.get("real_life") or p.get("real_life")
    return puntos + quedan

def main():
    es, distritos = leer("l10n-es.json"), leer("districts.json")
    puntos = unir(leer("locations.json"), leer("places.json"))
    pins = set(leer("../icons/pins/index.json"))
    claves = list(CATS)
    grupo_i = {g[0]: i for i, g in enumerate(GRUPOS)}
    for k, v in CATS.items():
        assert v[2] is None or v[2] in pins, f"falta la chincheta {v[2]} de {k}"
        assert os.path.exists(os.path.join(ORIGEN, "icons", v[3] + ".svg")), v[3]
    fuera, sin_tr, cuenta, usadas = [], 0, collections.Counter(), []
    for p in puntos:
        tipo = p.get("type") or ""
        clave = POR_TIPO.get(tipo) or (SERVICIO.get(p.get("service") or "") or CLASE.get(p["kind"]) if not tipo else None)
        if not clave:
            print("AVISO, tipo nuevo sin categoría:", tipo, p["id"]); continue
        prosa, datos = separar(p.get("description"))
        tr = es["items"].get(p["id"])
        if prosa:
            if tr and tr["h"] == huella(prosa): prosa = tr["d"]
            else: sin_tr += 1
        reto = ""
        m = re.match(r"^(?:Desafío|Challenge)\s?:\s*(.+)$", prosa, re.S)
        if m: prosa, reto = "", m[1][0].upper() + m[1][1:]
        zona = next((i for i, d in enumerate(distritos) if any(dentro(p["x"], p["y"], a) for a in d["rings"])), -1)
        if zona < 0:
            cerca = min(range(len(distritos)), key=lambda i: math.hypot(distritos[i]["x"] - p["x"], distritos[i]["y"] - p["y"]))
        else: cerca = zona
        nombre = es["names"].get(p["name"]) or p["name"]
        area = (p.get("area") or "").strip()
        o = {"i": p["id"], "c": claves.index(clave), "x": round(p["x"], 2), "y": round(p["y"], 2), "n": nombre, "z": zona, "q": cerca}
        if nombre != p["name"]: o["o"] = p["name"]
        if prosa: o["d"] = medidas(prosa)
        if reto: o["r"] = medidas(reto)
        if datos: o["f"] = [[es["facts"].get(a, a), valor(a, b)] for a, b in datos]
        if area and area != (distritos[zona]["name"] if zona >= 0 else ""): o["a"] = area
        if p.get("real_life"): o["v"] = p["real_life"]
        if p.get("areas"): o["s"] = p["areas"]
        if p.get("edition"): o["u"] = 1
        if p.get("screenshot"):
            o["p"] = os.path.basename(p["screenshot"]); usadas.append(o["p"])
        fuera.append(o); cuenta[clave] += 1
    datos = {
        "grupos": [{"k": g[0], "n": g[1], "color": g[2], "m": g[3]} for g in GRUPOS],
        "cats": [{"k": k, "g": grupo_i[v[0]], "n": v[1], "pin": v[2], "ico": v[3], "cien": v[4]} for k, v in CATS.items()],
        "zonas": [{"n": d["name"], "x": d["x"], "y": d["y"]} for d in distritos],
        # Dibujo de cada icono de reserva, para pintarlo en blanco sobre el color del grupo
        "iconos": {n: re.sub(r"\s+", " ", re.search(r"<svg[^>]*>(.*)</svg>", open(os.path.join(ORIGEN, "icons", n + ".svg"), encoding="utf-8").read(), re.S)[1]).strip()
                   for n in sorted({v[3] for v in CATS.values()})},
        "puntos": fuera,
    }
    os.makedirs(os.path.join(AQUI, "datos"), exist_ok=True)
    with open(os.path.join(AQUI, "datos", "datos.js"), "w", encoding="utf-8") as f:
        f.write("// Datos de Open GTA 6 Map (github.com/fbritoferreira/gta6), CC BY 4.0. Adaptados: ver CREDITOS.txt\n")
        f.write("window.MAPA=" + json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + ";\n")
    for de, a in (("tiles/day", "mapa/dia"), ("tiles/night", "mapa/noche"), ("tiles-low/day", "mapa/dia"),
                  ("tiles-low/night", "mapa/noche"), ("icons", "iconos")):
        shutil.copytree(os.path.join(ORIGEN, de), os.path.join(AQUI, a), dirs_exist_ok=True)
    os.makedirs(os.path.join(AQUI, "fotos"), exist_ok=True)
    for f in set(usadas):
        shutil.copyfile(os.path.join(ORIGEN, "screenshots", f), os.path.join(AQUI, "fotos", f))
    print(len(fuera), "puntos;", len(set(usadas)), "fotos;", sin_tr, "textos sin traducción al día;", sum(1 for o in fuera if o["z"] < 0), "fuera de distritos")
    for k in claves: print(f"{cuenta[k]:5} {CATS[k][1]}")

main()
