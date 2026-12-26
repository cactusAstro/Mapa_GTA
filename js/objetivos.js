"use strict";
// Los 35 objetivos del 100 % y cuánto pide cada uno. Los números coinciden en PowerPyx, Timesaver
// y Push Square (diciembre de 2026); el peso en % viene solo de Stealthy Gaming.
//   pide / total   lo que exige el juego y lo que existe
//   cats           categorías del mapa que cuentan para él
//   ver            categorías que ayudan pero no se cuentan solas
//   modo           cómo se hace: para juntar en una ruta cosas compatibles
//   si             condición extra del punto · unico: cuenta títulos distintos · doble: vale con Jason y con Lucia
window.OBJETIVOS = (() => {
  const en = p => p.o || p.n, reto = p => /(Trial|Stunt Run)$/.test(en(p)) && !/^Top Fun/.test(en(p));
  const camara = p => (p.f || []).some(f => f[1] === "Cámara acorazada");
  return [
    ["Historia y dinero", [
      { k: "historia", n: "Terminar la historia", pide: 1, peso: 50, tipo: "si", nota: "La mitad del 100 %. La lista del juego no aparece hasta que la acabas, aunque lo que hagas antes cuenta." },
      { k: "opcionales", n: "Tareas opcionales", pide: 100, peso: 6, ver: ["secundarias", "encargos", "meditacion"], nota: "Misiones de extraños, coches para Moses y Randy, retos de pesca de Cal, meditaciones… Hay más de 200, así que no hace falta buscarlas todas." },
      { k: "bandas", n: "Operaciones de bandas", pide: 39, total: 39, peso: 3, cats: ["bandas"], unico: 1, modo: "robos", nota: "Hacen falta todas, con sus objetos de valor clave." },
      { k: "bancos", n: "Atracos a bancos", pide: 22, total: 22, peso: 2, cats: ["bancos"], modo: "robos", nota: "Hacen falta todos. Consigue antes el inhibidor de paquetes de tinta." },
      { k: "camaras", n: "Cámaras acorazadas", pide: 8, total: 8, peso: 2, cats: ["bancos"], si: camara, modo: "robos", nota: "Se abren tras una misión opcional del capítulo 4. Sigue a un furgón blindado hasta que un guardia lleve el dinero dentro." },
      { k: "prestamos", n: "Préstamos rápidos", pide: 7, total: 7, peso: 2, cats: ["prestamos"], modo: "robos", nota: "Hacen falta los siete." },
      { k: "smash", n: "Smash 'n' Grabs", pide: 34, total: 35, peso: 2, cats: ["smash"], modo: "robos" },
      { k: "atracos", n: "Atracos a tiendas", pide: 50, total: 91, peso: 2, cats: ["atracables"], modo: "robos", nota: "Con 50 basta: haz los que te pillen de paso." },
      { k: "narcoticos", n: "Vender droga", pide: 100000, peso: 2, tipo: "$", ver: ["peristas", "kitty", "flamencos"], nota: "Las operaciones de bandas y los flamencos te la dan. Véndela a un perista." },
      { k: "joyas", n: "Vender joyas", pide: 100000, peso: 2, tipo: "$", ver: ["peristas", "smash", "relojes"], nota: "Los Smash 'n' Grabs son la fuente más clara." },
      { k: "billetes", n: "Vender billetes marcados", pide: 250000, peso: 2, tipo: "$", ver: ["peristas", "bancos"], nota: "Salen de los bancos: al hacer los 22 llevas mucho avanzado." },
      { k: "coches", n: "Vender vehículos", pide: 200000, peso: 2, tipo: "$", ver: ["peristas", "encargos"], nota: "La lista de deseos de Randy y los coches con rastreador bastan para llegar." },
    ]],
    ["Exploración y actividades", [
      { k: "acrobacias", n: "Acrobacias", pide: 300, total: 397, peso: 1, cats: ["puentes", "saltos", "canto", "base"], modo: "coche", nota: "Vale cualquier mezcla y sobran 97. Lo más rápido es pasar bajo los puentes volando. El desafío extra de cada salto no hace falta." },
      { k: "flamencos", n: "Flamencos de cocaína", pide: 100, total: 125, peso: 1, cats: ["flamencos"], modo: "coche", nota: "Basta con romperlos, no hay que recoger la droga." },
      { k: "waink", n: "Escaneos de WAiNK", pide: 100, total: 108, peso: 1, cats: ["wcuriosidades", "wesculturas", "wlugares", "wnoflusher"], modo: "coche" },
      { k: "cartas", n: "Colecciones de cartas", pide: 15, total: 18, peso: 1, tipo: "cartas", modo: "coche", nota: "Solo hacen falta 15 de 18. Dejar tres de las de 36 cartas ahorra 108 cartas: el mapa ya no te las pide." },
      { k: "revistas", n: "Revistas, libros y cómics", pide: 30, total: 34, peso: 1, cats: ["revistas", "comics", "intercambio"], unico: 1, modo: "coche", nota: "Cuentan títulos distintos. El mismo título sale en varios sitios y solo vale una vez." },
      { k: "estilos", n: "Estilos descubiertos", pide: 70, total: 79, peso: 1, cats: ["estilos", "revtatuajes"], unico: 1, modo: "coche", nota: "En el mapa hay 41 puntos, menos de los que pide el juego. Suma aquí los que consigas por otro lado." },
      { k: "submarinos", n: "Descubrimientos submarinos", pide: 33, total: 33, peso: 1, cats: ["submarinos"], modo: "agua", nota: "Hacen falta todos." },
      { k: "kenton", n: "Colecciones de Kenton", pide: 5, total: 7, peso: 1, cats: ["naufragios"], ver: ["tesoros"], modo: "agua", nota: "Marca el punto de buceo cuando tengas todos los tesoros de ese naufragio. Con 5 de 7 basta." },
      { k: "meditacion", n: "Meditaciones", pide: 15, total: 18, peso: 1, cats: ["meditacion"], doble: 1, modo: "coche", nota: "Llama a tu pareja y hacedla juntos: cuenta por Jason y por Lucia. Aquí cada sitio suma dos." },
      { k: "listas", n: "Listas de reproducción", pide: 2, total: 2, peso: 1, tipo: "listas", modo: "coche", nota: "Son dos listas: The Sniper of La Perle (4 partes) y The Vault Radio (3 partes)." },
      { k: "carreras", n: "Carreras ganadas", pide: 30, total: 40, peso: 1, cats: ["carreras"], si: p => !reto(p) && !/^Top Fun/.test(en(p)), modo: "pruebas" },
      { k: "retos", n: "Oros en desafíos de carreras", pide: 10, total: 13, peso: 1, cats: ["carreras"], si: reto, modo: "pruebas", nota: "Una guía pide 30, pero solo existen 13; las otras dos dicen 10." },
      { k: "drones", n: "Contrarrelojes con dron", pide: 42, total: 42, peso: 1, cats: ["drones"], modo: "pruebas", nota: "Hacen falta todas. En la tercera de cada sitio vale con terminar." },
      { k: "tiro", n: "Oros en campos de tiro", pide: 42, total: 42, peso: 1, ver: ["tiro"], nota: "Hacen falta todos los oros. Los desafíos de cada campo no cuentan. Apunta aquí tus medallas." },
      { k: "baloncesto", n: "Canastas de baloncesto", pide: 90, total: 100, peso: 1, cats: ["baloncesto"], modo: "coche", nota: "Mete una canasta en 90 sitios distintos." },
      { k: "billar", n: "Rivales de billar", pide: 5, total: 7, peso: 1, ver: ["billar"], nota: "Gana a 5 rivales distintos." },
      { k: "minigolf", n: "Minigolf", pide: 2, total: 3, peso: 1, cats: ["minigolf"], modo: "pruebas" },
      { k: "videojuegos", n: "Videojuegos probados", pide: 4, total: 4, peso: 1, ver: ["recreativas"], nota: "Empieza cada uno de los cuatro; no hay que ganar." },
      { k: "bret", n: "Encargos de Bret", pide: 15, total: 15, peso: 1, cats: ["bret"], modo: "pruebas", nota: "Hacen falta los 15. Es lo único que obliga a cazar." },
      { k: "desafios", n: "Desafíos completados", pide: 70, total: 80, peso: 1, nota: "Déjalos para el final: muchos salen solos mientras juegas." },
    ]],
    ["Descubrir", [
      { k: "vehiculos", n: "Vehículos escaneados", pide: 200, total: 277, peso: 1, ver: ["concesionarios", "quedadas"], nota: "Modelos normales, escaneados con WAiNK. Los «destacados» no cuentan. Escanea desde el primer día." },
      { k: "armas", n: "Armas normales", pide: 50, total: 66, peso: 1, ver: ["armas", "ammu"] },
      { k: "animales", n: "Animales estudiados", pide: 100, total: 255, peso: 1, ver: ["caza", "animales"], nota: "Basta mirarlos con los prismáticos. Los peces cuentan al nadar cerca." },
    ]],
  ];
})();
// Cartas de cada colección (480 en total)
window.TAMANOS = { "americas-next-top-hooker": 24, "backyard-wrestling": 12, delights: 18, "ed-comics": 36, "jack-of-hearts": 36, "liberty-city-penetrators": 24, "liberty-city-swingers": 24, "liberty-city-wrath": 24, "los-santos-corkers": 24, "los-santos-panic": 24, "los-santos-pounders": 24, nine1nine: 36, "right-wing": 36, "legends-of-ratface": 36, "vice-city-club-de-futbol": 30, "vice-city-flamingos": 24, "vice-city-manatees": 24, "vice-city-narcos": 24 };
