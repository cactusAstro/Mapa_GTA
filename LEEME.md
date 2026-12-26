# Mapa de GTA 6

Haz doble clic en `index.html`. No necesita internet ni instalar nada.

- **Tu progreso** se guarda en el navegador con el que lo abras. Usa siempre el mismo y descarga una copia de vez en cuando en «Lo mío».
- **No muevas ni renombres la carpeta** sin descargar antes una copia: el navegador podría tratarla como otra página y empezar de cero.
- Es solo para uso privado: las fotos y el mapa del juego son de Rockstar. Créditos en `CREDITOS.txt`.

## Cómo ir rápido
1. En «Plan 100 %», abre los objetivos que ya tengas empezados y escribe lo que llevas.
2. Elige «En coche», «Volando»… y pulsa «Llévame a la mejor zona».
3. En la barra de abajo, «Hecho y siguiente» (o la tecla espacio) marca la parada y te lleva a la próxima.

Clic derecho en un punto del mapa lo marca al momento. Clic en una foto la abre a pantalla completa.

## A pie de calle
La planta de los edificios, las calles y el suelo salen del mapa. **Alturas, fachadas, árboles y coches son inventados** y el terreno es plano: sirve para orientarse, no es la imagen del juego. Abajo salen las capturas reales de la zona.

## Actualizar los puntos
Descarga y descomprime `https://github.com/fbritoferreira/gta6` (Code → Download ZIP) y ejecuta, desde esta carpeta:

    python3 -I herramientas/preparar_datos.py RUTA_DE_LA_CARPETA_DESCOMPRIMIDA

Tu progreso se conserva. Si aparece un tipo de punto nuevo, el programa avisa y hay que añadirlo a `CATS`.

Las calles se rehacen con `preparar_calles.py` y los edificios y el suelo con `calcar_calles.swift`; cada archivo explica su uso al principio.
