// Calca los edificios de la imagen del mapa y prepara el suelo para la vista a pie de calle.
// Uso: swiftc -O herramientas/calcar_calles.swift -o /tmp/calcar && /tmp/calcar CARPETA_MAPA_GTA6 [colores]
import Foundation
import ImageIO
import CoreGraphics

let raiz = CommandLine.arguments[1]
let dia = raiz + "/mapa/dia/4"
// Nivel 4: cada mosaico cubre 16 unidades (512 m) en 1024 px. Trabajamos a 1 m por celda.
let N = 512, X0 = 10, X1 = 52, Y0 = 10, Y1 = 50
func pixeles(_ ruta: String, _ lado: Int) -> [UInt8]? {
  guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: ruta) as CFURL, nil), let im = CGImageSourceCreateImageAtIndex(s, 0, nil) else { return nil }
  var b = [UInt8](repeating: 0, count: lado * lado * 4)
  let c = CGContext(data: &b, width: lado, height: lado, bitsPerComponent: 8, bytesPerRow: lado * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.interpolationQuality = .medium
  c.draw(im, in: CGRect(x: 0, y: 0, width: lado, height: lado))
  return b
}
if CommandLine.arguments.count > 2 {
  var h = [Int: Int]()
  for f in try! FileManager.default.contentsOfDirectory(atPath: dia) { if let p = pixeles(dia + "/" + f, 256) { for i in stride(from: 0, to: p.count, by: 4) { h[(Int(p[i]) >> 2) << 16 | (Int(p[i+1]) >> 2) << 8 | Int(p[i+2]) >> 2, default: 0] += 1 } } }
  for (k, v) in h.sorted(by: { $0.value > $1.value }).prefix(45) { print(String(format: "#%02x%02x%02x %d", (k >> 16) * 4 + 2, (k >> 8 & 255) * 4 + 2, (k & 255) * 4 + 2, v)) }
  exit(0)
}
let W = (X1 - X0) * N, H = (Y1 - Y0) * N
var m = [UInt8](repeating: 0, count: W * H)
for ty in Y0..<Y1 { for tx in X0..<X1 {
  guard let p = pixeles("\(dia)/4,\(ty),\(tx).webp", N) else { continue }
  for y in 0..<N { for x in 0..<N {
    let i = (y * N + x) * 4, r = Int(p[i]), g = Int(p[i+1]), b = Int(p[i+2])
    // lavanda de edificio: 207,197,232
    let d = abs(r - 207) + abs(g - 197) + abs(b - 232)
    if d < 26 { m[((ty - Y0) * N + y) * W + (tx - X0) * N + x] = 1 }
  } }
} }
// Quita líneas sueltas y tapa huecos: apertura de 3x3
func paso(_ a: [UInt8], _ n: Int, _ f: (Int) -> Bool) -> [UInt8] {
  var o = a
  for y in 1..<(H - 1) { for x in 1..<(W - 1) { let i = y * W + x
    var s = 0; for dy in [-W, 0, W] { s += Int(a[i+dy-1]) + Int(a[i+dy]) + Int(a[i+dy+1]) }
    o[i] = f(s) ? 1 : 0 } }
  return o
}
m = paso(m, 0) { $0 >= 5 }          // suaviza
m = paso(m, 0) { $0 == 9 }          // erosiona
m = paso(m, 0) { $0 >= 1 }          // dilata
// Contornos: sigue el borde de cada mancha
var visto = [UInt8](repeating: 0, count: W * H)
struct P { var x: Double, y: Double }
func simplificar(_ p: [P], _ e: Double) -> [P] {
  if p.count < 3 { return p }
  var usa = [Bool](repeating: false, count: p.count); usa[0] = true; usa[p.count-1] = true
  var pila = [(0, p.count - 1)]
  while let (a, b) = pila.popLast() {
    var d = 0.0, k = -1; let A = p[a], B = p[b], l = max(hypot(B.x-A.x, B.y-A.y), 1e-9)
    if b - a > 1 { for i in (a+1)..<b { let q = p[i], v = l < 1e-6 ? hypot(q.x-A.x, q.y-A.y) : abs((B.x-A.x)*(A.y-q.y) - (A.x-q.x)*(B.y-A.y)) / l; if v > d { d = v; k = i } } }
    if d > e { usa[k] = true; pila.append((a, k)); pila.append((k, b)) }
  }
  return p.indices.filter { usa[$0] }.map { p[$0] }
}
var salida = [String](), total = 0, vertices = 0
// recorrido por aristas de celda: deja el relleno siempre a la derecha
let DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]
func lleno(_ x: Int, _ y: Int) -> Bool { x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] == 1 }
for y in 1..<(H-1) { for x in 1..<(W-1) where m[y*W+x] == 1 && m[(y-1)*W+x] == 0 && visto[y*W+x] == 0 {
  var cx = x, cy = y, d = 0, borde = [P]()   // esquina superior izquierda, hacia la derecha
  repeat {
    if d == 0 { visto[cy*W+cx] = 1 }
    borde.append(P(x: Double(cx), y: Double(cy)))
    cx += DX[d]; cy += DY[d]
    // celdas por delante, a izquierda y derecha del sentido de la marcha
    let (li, de): (Bool, Bool)
    switch d { case 0: (li, de) = (lleno(cx, cy-1), lleno(cx, cy)); case 1: (li, de) = (lleno(cx, cy), lleno(cx-1, cy)); case 2: (li, de) = (lleno(cx-1, cy), lleno(cx-1, cy-1)); default: (li, de) = (lleno(cx-1, cy-1), lleno(cx, cy-1)) }
    if !de { d = (d + 1) % 4 } else if li { d = (d + 3) % 4 }
  } while !(cx == x && cy == y && d == 0) && borde.count < 40000
  var a = 0.0; for i in borde.indices { let q = borde[(i+1) % borde.count]; a += borde[i].x * q.y - q.x * borde[i].y }
  a /= 2
  if a < 24 { continue }  // hueco interior (área negativa) o demasiado pequeño
  // parte por el punto más lejano para simplificar un anillo cerrado
  let k = borde.indices.max { hypot(borde[$0].x-borde[0].x, borde[$0].y-borde[0].y) < hypot(borde[$1].x-borde[0].x, borde[$1].y-borde[0].y) }!
  let s = simplificar(Array(borde[0...k]), 1.3).dropLast() + simplificar(Array(borde[k...]) + [borde[0]], 1.3).dropLast()
  if s.count < 3 { continue }
  total += 1; vertices += s.count
  salida.append("[" + s.map { "\(Int($0.x) + X0 * N),\(Int($0.y) + Y0 * N)" }.joined(separator: ",") + "]")
} }
try! FileManager.default.createDirectory(atPath: raiz + "/calle/suelo", withIntermediateDirectories: true)
try! ("// Edificios calcados de la imagen del mapa. Metros desde la esquina del mapa: x,y,x,y…\nwindow.EDIFICIOS=[" + salida.joined(separator: ",\n") + "];\n").write(toFile: raiz + "/calle/edificios.js", atomically: true, encoding: .utf8)
// Suelo: cada mosaico en un .js, porque un archivo abierto con doble clic no deja usar imágenes sueltas en 3D
var suelos = 0
for f in try! FileManager.default.contentsOfDirectory(atPath: dia) where f.hasSuffix(".webp") {
  let d = try! Data(contentsOf: URL(fileURLWithPath: dia + "/" + f)), n = String(f.dropFirst(2).dropLast(5))
  try! "SUELO(\"\(n)\",\"data:image/webp;base64,\(d.base64EncodedString())\");".write(toFile: "\(raiz)/calle/suelo/\(n).js", atomically: true, encoding: .utf8); suelos += 1
}
print(total, "edificios,", vertices, "vértices,", suelos, "mosaicos de suelo")
