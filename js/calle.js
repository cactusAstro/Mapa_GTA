"use strict";
// Vista a pie de calle. Todo en metros: x hacia el este, y hacia el sur, h hacia arriba.
// La planta de los edificios, las calles y el suelo salen del mapa. Alturas, fachadas, árboles y coches son inventados.
window.PieDeCalle = (() => {
const LADO = 512, U = 32, OJOS = 1.7;                    // un mosaico de suelo = 512 m; una unidad del mapa = 32 m
const ALTURAS = [["A pie", OJOS], ["Desde un tejado", 28], ["Desde el aire", 110]];
const az = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };   // azar repetible
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
let gl, lienzo, raiz, X = null, prog = {}, malla = {}, mosaicos = new Map(), cola = [], ocupado = false;
let cam = { x: 0, y: 0, h: OJOS, giro: 0, alza: 0 }, alto = 0, destino = null, teclas = new Set(), cuadro = 0, antes = 0, calidad = 1, lentos = 0;

/* ---------------------------------------------------------------- mundo */
const celdas = new Map(), clave = (x, y) => Math.floor(y / LADO) + "," + Math.floor(x / LADO);
const celda = k => celdas.get(k) || (celdas.set(k, { edif: [], vias: [], toca: [], ed: [0, 0], vi: [0, 0], m2: 0 }), celdas.get(k));
const area = b => { let a = 0; for (let i = 0, n = b.length; i < n; i += 2) a += b[i] * b[(i + 3) % n] - b[(i + 2) % n] * b[i + 1]; return a / 2; };
const dentro = (b, x, y) => { let d = false; for (let i = 0, n = b.length, j = n - 2; i < n; j = i, i += 2) if ((b[i + 1] > y) !== (b[j + 1] > y) && x < (b[j] - b[i]) * (y - b[i + 1]) / (b[j + 1] - b[i + 1]) + b[i]) d = !d; return d; };
const edificioEn = (x, y) => (celdas.get(clave(x, y))?.toca || []).find(e => x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1 && dentro(e.b, x, y));

/** Triángulos del tejado: va cortando orejas del polígono. */
function triangular(b) {
  const n = b.length / 2, v = Array.from({ length: n }, (_, i) => i), t = [], cr = (a, c, d) => (b[2*c] - b[2*a]) * (b[2*d+1] - b[2*a+1]) - (b[2*c+1] - b[2*a+1]) * (b[2*d] - b[2*a]);
  let i = 0, fallos = 0;
  while (v.length > 3 && fallos <= v.length) {
    const m = v.length, a = v[(i + m - 1) % m], c = v[i % m], d = v[(i + 1) % m];
    if (cr(a, c, d) > 0 && !v.some(p => p !== a && p !== c && p !== d && cr(a, c, p) >= 0 && cr(c, d, p) >= 0 && cr(d, a, p) >= 0)) { t.push(a, c, d); v.splice(i % m, 1); fallos = 0; }
    else { i++; fallos++; }
    i %= v.length;
  }
  if (v.length >= 3) for (let k = 1; k < v.length - 1; k++) t.push(v[0], v[k], v[k + 1]);
  return t;
}
function prepararMundo() {
  EDIFICIOS.forEach((b, id) => {
    const xs = b.filter((_, i) => !(i % 2)), ys = b.filter((_, i) => i % 2), e = { b, id, m2: Math.abs(area(b)), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const c = celda(clave((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2));
    c.edif.push(e); c.m2 += e.m2;
    for (let y = Math.floor(e.y0 / LADO); y <= Math.floor(e.y1 / LADO); y++) for (let x = Math.floor(e.x0 / LADO); x <= Math.floor(e.x1 / LADO); x++) celda(y + "," + x).toca.push(e);
  });
  for (const l of CALLES) for (let i = 1; i + 3 < l.length; i += 2) { const s = [l[0], l[i], l[i+1], l[i+2], l[i+3]]; celda(clave((s[1] + s[3]) / 2, (s[2] + s[4]) / 2)).vias.push(s); }
  const E = [], V = [];
  for (const [k, c] of celdas) {
    const [cy, cx] = k.split(",").map(Number); let m = 0;
    for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) m += celdas.get((cy + y) + "," + (cx + x))?.m2 || 0;
    const denso = m / (9 * LADO * LADO);                 // cuánto hay construido alrededor: decide si caben torres
    c.ed[0] = E.length / 6;
    for (const e of c.edif) {
      const r = az(e.id), r2 = az(e.id + .5), a = e.m2;
      let h = a < 130 ? 3.6 + r * 1.6 : a < 420 ? 4 + r * (denso > .09 ? 8 : 4) : a < 4200 ? (denso > .09 ? 8 + r * r * 24 + (r2 > .8 ? 22 + denso * 260 * r : 0) : 5 + r * 7) : denso > .15 && r2 > .7 ? 16 + r * 34 : 7 + r * 10;
      e.h = h = a < 130 ? h : Math.round(h / 3.4) * 3.4 + 1;
      const s = Math.floor(az(e.id + .25) * 1000) + (a < 420 ? 0 : h > 45 ? 2000 : 1000), n = e.b.length;
      for (let i = 0; i < n; i += 2) {
        const x = e.b[i], y = e.b[i+1], q = e.b[(i+2) % n], w = e.b[(i+3) % n], l = Math.hypot(q - x, w - y), v = l < 2.4 ? -1 : Math.max(1, Math.round(l / 3.2)), u0 = v < 0 ? -1 : 0;
        E.push(x, 0, y, u0, s, h, q, 0, w, v, s, h, q, h, w, v, s, h, x, 0, y, u0, s, h, q, h, w, v, s, h, x, h, y, u0, s, h);
      }
      for (const i of triangular(e.b)) E.push(e.b[2*i], h, e.b[2*i+1], -1, s, h);
    }
    c.ed[1] = E.length / 6 - c.ed[0];
    c.vi[0] = V.length / 5;
    for (const [t, x, y, q, w] of [...c.vias].sort((a, b) => (a[0] === 0 ? -1 : a[0]) - (b[0] === 0 ? -1 : b[0]))) {
      if (t === 3) continue;
      const l = Math.hypot(q - x, w - y) || 1, g = t === 0 ? 6 : t === 4 ? 1.6 : .16, dx = (q - x) / l, dy = (w - y) / l, nx = -dy * g, ny = dx * g, j = t === 0 ? 1.5 : 0;
      const a = [x - dx * j, y - dy * j], b = [q + dx * j, w + dy * j];
      const p = (o, s, u) => V.push(o[0] + nx * s, o[1] + ny * s, u, s, t);
      p(a, -1, 0); p(b, -1, l); p(b, 1, l); p(a, -1, 0); p(b, 1, l); p(a, 1, 0);
    }
    c.vi[1] = V.length / 5 - c.vi[0];
  }
  return [new Float32Array(E), new Float32Array(V)];
}

/* ------------------------------------------------------------ sombreadores */
const COMUN = `#version 300 es
precision highp float;
uniform vec3 cam, sol; uniform float noche, tiempo, niebla;
float hs(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ru(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
vec3 cielo(vec3 d){
  float a=max(d.y,0.);
  vec3 dia=mix(vec3(.99,.80,.74),vec3(.36,.66,.93),smoothstep(0.,.36,a)); dia=mix(dia,vec3(.17,.42,.80),smoothstep(.3,1.,a));
  vec3 no=mix(vec3(.36,.17,.38),vec3(.07,.07,.20),smoothstep(0.,.4,a)); no=mix(no,vec3(.02,.02,.08),smoothstep(.3,1.,a));
  return mix(dia,no,noche);
}
vec3 conNiebla(vec3 c, vec3 r){ float d=length(r); return mix(c, cielo(vec3(r.x/d,.02,r.z/d)), smoothstep(niebla*.35,niebla,d)); }
vec3 luzDe(vec3 n){ float s=max(dot(n,sol),0.); return mix(vec3(.62,.62,.68)+vec3(.56,.47,.34)*s+.08*n.y, vec3(.27,.25,.40)+vec3(.13,.13,.20)*s, noche); }
`;
const FUENTES = {
  cielo: [`#version 300 es
in vec2 p; out vec2 q; void main(){ q=p; gl_Position=vec4(p,1.,1.); }`, COMUN + `
in vec2 q; uniform vec3 ej[3]; uniform vec2 campo; out vec4 o;
void main(){ vec3 d=normalize(ej[0]*q.x*campo.x+ej[1]*q.y*campo.y+ej[2]); vec3 c=cielo(d); float s=max(dot(d,sol),0.);
  c+=mix(vec3(1.,.85,.6)*(pow(s,900.)*2.+pow(s,12.)*.16), vec3(.9,.92,1.)*(smoothstep(.9994,.9997,s)+pow(s,60.)*.12), noche);
  if(d.y>.015){ vec2 k=d.xz/d.y*1.3+tiempo*.004; float f=ru(k)*.5+ru(k*2.1)*.27+ru(k*4.3)*.15+ru(k*8.7)*.08; float n=smoothstep(.52,.78,f)*smoothstep(.015,.2,d.y);
    c=mix(c,mix(vec3(1.,.96,.94),vec3(.20,.14,.27),noche),n*.75);
    vec2 e=d.xz/(1.+d.y)*170.; c+=noche*step(.9965,hs(floor(e)))*(1.-n)*smoothstep(.45,.1,length(fract(e)-.5))*.9; }
  o=vec4(c,1.); }`],
  suelo: [`#version 300 es
precision highp float; in vec2 p; uniform mat4 mvp; uniform vec3 cam; uniform vec2 esq; out vec2 uv; out vec3 r;
void main(){ uv=p; r=vec3(esq.x+p.x*512.-cam.x,-cam.y,esq.y+p.y*512.-cam.z); gl_Position=mvp*vec4(r,1.); }`, COMUN + `
in vec2 uv; in vec3 r; uniform sampler2D t; uniform float hay; out vec4 o;
void main(){ vec3 c=hay>.5?texture(t,uv).rgb:vec3(0.,.35,.57); vec2 m=uv*512.; float d=length(r), cerca=smoothstep(70.,8.,d), medio=smoothstep(500.,60.,d);
  float rb=c.r-c.b, agua=smoothstep(.16,.27,-rb), arena=smoothstep(.27,.36,rb), hierba=smoothstep(.07,.12,rb)*(1.-arena), asf=smoothstep(.925,.96,c.g)*(1.-hierba)*(1.-arena);
  float g=ru(m*7.), g2=ru(m*.6), g3=ru(m*.09);
  vec2 lo=abs(fract(m/1.5)-.5); float junta=smoothstep(.46,.495,max(lo.x,lo.y))*cerca;
  vec3 s=vec3(.72,.69,.67)*(.93+.10*g3)-junta*.09-(g-.5)*.05*cerca;
  s=mix(s,vec3(.30,.30,.33)*(.88+.18*g2*medio+.1*g3)+(g-.5)*.07*cerca,asf);
  s=mix(s,mix(vec3(.30,.47,.20),vec3(.44,.55,.26),g3*.8+g2*.25)*(1.+(g-.5)*.35*cerca+(g2-.5)*.16*medio),hierba);
  s=mix(s,vec3(.93,.83,.63)*(.95+.07*g3)+(g-.5)*.06*cerca+(g2-.5)*.04*medio,arena);
  s*=luzDe(vec3(0.,1.,0.));
  if(agua>0.){ vec2 w=m*.35; float a=ru(w+tiempo*.5)+ru(w*2.3-tiempo*.7)*.5, b=ru(w.yx+9.-tiempo*.45)+ru(w.yx*2.1+tiempo*.6)*.5;
    vec3 n=normalize(vec3((a-.75)*.22*medio,1.,(b-.75)*.22*medio)), v=r/d, f=reflect(v,n); f.y=abs(f.y);
    vec3 fondo=mix(vec3(.03,.24,.36),vec3(.13,.62,.66),smoothstep(.32,.78,c.g))*mix(1.,.22,noche);
    vec3 h=mix(fondo,cielo(f),.12+.75*pow(1.-max(dot(-v,n),0.),4.))+pow(max(dot(f,sol),0.),180.)*mix(.9,.35,noche);
    s=mix(s,h,agua); }
  o=vec4(conNiebla(s,r),1.); }`],
  via: [`#version 300 es
precision highp float; in vec2 p; in vec3 u; uniform mat4 mvp; uniform vec3 cam; out vec3 k; out vec3 r;
void main(){ k=u; r=vec3(p.x-cam.x,-cam.y,p.y-cam.z); gl_Position=mvp*vec4(r,1.); }`, COMUN + `
in vec3 k; in vec3 r; out vec4 o;
void main(){ float d=length(r), a=1.; vec3 c;
  if(k.z<.5){ float x=abs(k.y); c=vec3(.28,.28,.31); float an=fwidth(k.y)+.004;
    c=mix(c,vec3(.93),smoothstep(an,0.,abs(x-.93)-.012)*.8); c=mix(c,vec3(.93),smoothstep(an,0.,abs(x-.33)-.012)*step(fract(k.x/9.),.4)*.8*smoothstep(260.,80.,d)); }
  else if(k.z<3.5){ c=k.z<1.5?vec3(.95,.76,.25):vec3(.93); a=(k.z<1.5?1.:step(fract(k.x/7.),.45))*smoothstep(230.,60.,d)*.85; }
  else { float x=abs(k.y); c=mix(vec3(.42,.38,.35),vec3(.33,.25,.2),step(fract(k.x/.7),.38)*step(x,.8)*smoothstep(120.,20.,d)); c=mix(c,vec3(.68),smoothstep(.05,.02,abs(x-.45))); }
  o=vec4(conNiebla(c*luzDe(vec3(0,1,0)),r),a); }`],
  casa: [`#version 300 es
precision highp float; in vec3 p; in vec3 u; uniform mat4 mvp; uniform vec3 cam, sol; uniform float sombra; out vec3 r; out vec3 k; out float y;
void main(){ vec3 q=p; if(sombra>.5){ q.xz-=sol.xz/sol.y*q.y; q.y=0.; } r=q-cam; k=u; y=p.y; gl_Position=mvp*vec4(r,1.); }`, COMUN + `
in vec3 r; in vec3 k; in float y; uniform float sombra; out vec4 o;
void main(){ if(sombra>.5){ o=vec4(.05,.04,.14,.36*(1.-noche)*smoothstep(niebla*.8,niebla*.3,length(r))); return; }
  vec3 n=normalize(cross(dFdx(r),dFdy(r))); if(dot(n,r)>0.) n=-n;
  float tipo=floor(k.y/1000.+.001), s=fract(k.y/1000.), d=length(r), i=floor(s*8.); vec3 c;
  c=i<1.?vec3(1.,.96,.89):i<2.?vec3(1.,.74,.64):i<3.?vec3(.63,.90,.82):i<4.?vec3(1.,.88,.58):i<5.?vec3(.62,.80,.97):i<6.?vec3(.99,.94,.95):i<7.?vec3(1.,.66,.74):vec3(.93,.84,.72);
  if(tipo>1.5) c=mix(c,vec3(.72,.80,.86),.75);
  vec3 luces=vec3(0.);
  if(n.y>.6){ c=tipo<.5?mix(vec3(.72,.42,.32),vec3(.80,.78,.75),step(.45,s)):vec3(.74,.73,.74); c*=.94+.1*ru((r.xz+cam.xz)*.4); }
  else { float planta=y/3.4, resto=k.z-y, an=fwidth(planta)+fwidth(k.x);
    c*=.97+.05*ru(vec2(k.x*2.,y)); c*=mix(.72,1.,smoothstep(0.,1.6,y));
    c=mix(c,c*1.12,step(resto,.8));
    if(k.x>=0.&&resto>1.){ vec2 f=vec2(fract(k.x),fract(planta)); vec2 id=vec2(floor(k.x),floor(planta)); float bajo=step(y,3.4)*step(.5,tipo);
      vec2 a=tipo>1.5?vec2(.06,.12):mix(vec2(.24,.28),vec2(.07,.08),bajo), b=tipo>1.5?vec2(.94,.95):mix(vec2(.76,.80),vec2(.93,.84),bajo);
      vec2 e=vec2(fwidth(k.x),fwidth(planta))*.7+.004; vec2 z=smoothstep(a-e,a+e,f)*smoothstep(b+e,b-e,f); float v=mix(z.x*z.y,(b.x-a.x)*(b.y-a.y),smoothstep(.35,1.1,an));
      if(tipo<.5&&id.x>.5&&id.x<1.5&&y<3.4){ v*=0.; float pu=step(.28,f.x)*step(f.x,.72)*step(y,2.2); c=mix(c,vec3(.36,.22,.2)+s*.25,pu); }
      float h=hs(id+floor(k.y)); vec3 vi=mix(vec3(.13,.20,.27),cielo(normalize(reflect(r/d,n)+vec3(0,.12,0))),.38+.25*step(1.5,tipo));
      float on=step(tipo<.5?.45:.58,h); on=mix(on,.45,smoothstep(.5,1.4,an));
      c=mix(c,vi,v); luces=mix(vec3(1.,.76,.42),vec3(1.,.55,.72),step(.93,h))*v*on*noche*1.05*(bajo>.5?1.2:.85); } }
  o=vec4(conNiebla(c*luzDe(n)+luces,r),1.); }`],
  cosa: [`#version 300 es
precision highp float; in vec3 p; in vec4 col; in vec4 pos; in vec2 mas; uniform mat4 mvp; uniform vec3 cam, sol; uniform float sombra; out vec3 r; out vec4 k; out float se; out float y;
void main(){ float s=sin(pos.z),c=cos(pos.z); vec3 q=p*pos.w; y=q.y; q=vec3(q.x*c-q.z*s+pos.x,q.y,q.x*s+q.z*c+pos.y); if(sombra>.5){ q.xz-=sol.xz/sol.y*q.y; q.y=0.; } r=q-cam; k=col; se=mas.x; gl_Position=mvp*vec4(r,1.); }`, COMUN + `
in vec3 r; in vec4 k; in float se; in float y; uniform float sombra; out vec4 o;
void main(){ if(sombra>.5){ o=vec4(.05,.04,.14,.36*(1.-noche)*smoothstep(niebla*.8,niebla*.3,length(r))); return; }
  vec3 n=normalize(cross(dFdx(r),dFdy(r))); if(dot(n,r)>0.) n=-n;
  float i=floor(se*7.); vec3 t=i<1.?vec3(.95):i<2.?vec3(.10,.11,.13):i<3.?vec3(.83,.16,.22):i<4.?vec3(.16,.50,.72):i<5.?vec3(.96,.62,.72):i<6.?vec3(.66,.68,.71):vec3(.95,.72,.20);
  vec3 c=k.a>.9&&k.a<1.1?t:k.rgb*(k.a<.1?.86+.28*se:1.); vec3 l=c*luzDe(n); if(k.a>1.5) l=mix(c*luzDe(n),c*1.3,noche);
  o=vec4(conNiebla(l,r),1.); }`],
};
function programa([v, f]) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
function vao(pr, datos, attrs, paso) { // attrs: [nombre, tamaño, desplazamiento]
  const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW);
  for (const [n, t, d] of attrs) { const l = gl.getAttribLocation(pr.p, n); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, t, gl.FLOAT, false, paso * 4, d * 4); }
  gl.bindVertexArray(null); return v;
}

/* -------------------------------------------------- palmeras, árboles, coches */
// Color: alfa 0 = color fijo con variación, 1 = pintura del coche, 2 = brilla de noche
function modelos() {
  const M = {}, nuevo = n => (M[n] = []), tri = (m, c, ...p) => p.forEach(q => m.push(...q, ...c));
  const quad = (m, c, a, b, d, e) => tri(m, c, a, b, d, a, d, e);
  const caja = (m, c, x, y, z, X2, Y2, Z2, est = 0) => { const a = [x, y, z], b = [X2, y, z], d = [X2, y, Z2], e = [x, y, Z2], f = [x + est, Y2, z + est * .4], g = [X2 - est, Y2, z + est * .4], h = [X2 - est, Y2, Z2 - est * .4], i = [x + est, Y2, Z2 - est * .4]; quad(m, c, a, b, g, f); quad(m, c, b, d, h, g); quad(m, c, d, e, i, h); quad(m, c, e, a, f, i); quad(m, c, f, g, h, i); };
  const tubo = (m, c, x0, y0, r0, x1, y1, r1, n = 6) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; quad(m, c, [x0 + Math.cos(a) * r0, y0, Math.sin(a) * r0], [x0 + Math.cos(b) * r0, y0, Math.sin(b) * r0], [x1 + Math.cos(b) * r1, y1, Math.sin(b) * r1], [x1 + Math.cos(a) * r1, y1, Math.sin(a) * r1]); } };
  let m = nuevo("palmera"); const tr = [.52, .43, .34, 0];
  tubo(m, tr, 0, 0, .22, .12, 3, .16); tubo(m, tr, .12, 3, .16, .42, 6.2, .13); tubo(m, tr, .42, 6.2, .13, .9, 9, .12);
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.2832 + az(i) * .3, l = 2.7 + az(i + 9) * .7, s = .5 + az(i + 20) * .9, v = i % 2 ? [.24, .46, .20, 0] : [.33, .55, .23, 0]; let o = [.9, 9, 0], w0 = .12;
    for (let k = 1; k <= 4; k++) { const t = k / 4, q = [.9 + Math.cos(a) * l * t, 9 + s * t * 1.7 - 3 * t * t, Math.sin(a) * l * t], w = k === 4 ? .02 : .42 * Math.sin(t * 2.6) + .08, nx = -Math.sin(a), nz = Math.cos(a);
      for (const d of [-1, 1]) quad(m, v, o, q, [q[0] + nx * w * d, q[1] - w * .55, q[2] + nz * w * d], [o[0] + nx * w0 * d, o[1] - w0 * .55, o[2] + nz * w0 * d]); o = q; w0 = w; } }
  m = nuevo("arbol"); tubo(m, [.40, .31, .24, 0], 0, 0, .2, .05, 2.6, .13);
  const bola = (x, y, z, r, c) => { const N = 7, K = 5, P = (i, j) => { const f = 1 + (az(x * 9 + i % N * 3.1 + j * 7) - .5) * .3, a = i / N * 6.2832, b = j / K * Math.PI; return [x + Math.sin(b) * Math.cos(a) * r * f, y + Math.cos(b) * r * f * .85, z + Math.sin(b) * Math.sin(a) * r * f]; }; for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) quad(m, c, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)); };
  bola(0, 4.1, 0, 1.9, [.25, .44, .19, 0]); bola(1.3, 3.5, .5, 1.3, [.30, .50, .21, 0]); bola(-1.1, 3.6, -.7, 1.35, [.22, .40, .18, 0]);
  m = nuevo("coche"); const cr = [.10, .13, .17, 0], ne = [.06, .06, .07, 0];
  caja(m, [1, 1, 1, 1], -2.2, .34, -.9, 2.2, .92, .9, .08); caja(m, cr, -1.35, .92, -.8, 1.0, 1.42, .8, .42); caja(m, [1, 1, 1, 1], -.93, 1.42, -.63, .58, 1.46, .63);
  for (const x of [-1.38, 1.38]) for (const z of [-.9, .72]) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = (i + 1) / 8 * 6.2832, P = (t, k) => [x + Math.cos(t) * .34, .34 + Math.sin(t) * .34, z + k]; quad(m, ne, P(a, 0), P(b, 0), P(b, .19), P(a, .19)); tri(m, ne, [x, .34, z], P(a, 0), P(b, 0)); tri(m, ne, [x, .34, z + .19], P(a, .19), P(b, .19)); } }
  for (const z of [-.72, .42]) { quad(m, [1, .95, .8, 2], [2.205, .6, z], [2.205, .6, z + .3], [2.17, .76, z + .3], [2.17, .76, z]); quad(m, [.8, .08, .08, 2], [-2.205, .6, z], [-2.205, .6, z + .3], [-2.17, .76, z + .3], [-2.17, .76, z]); }
  m = nuevo("farola"); tubo(m, [.36, .38, .42, 0], 0, 0, .09, 0, 6.6, .06); caja(m, [.36, .38, .42, 0], -.05, 6.55, -.05, 1.6, 6.65, .05); caja(m, [1, .86, .62, 2], 1.05, 6.45, -.13, 1.75, 6.55, .13);
  return M;
}
const claseEn = (x, y) => { // terreno según el color del mapa
  const m = mosaicos.get(clave(x, y)); if (!m?.px) return "";
  const i = ((Math.floor(y) % LADO + LADO) % LADO * LADO + (Math.floor(x) % LADO + LADO) % LADO) * 4, r = m.px[i], g = m.px[i+1], b = m.px[i+2], d = r - b;
  return d < -50 ? "agua" : d > 78 ? "arena" : d > 24 ? "hierba" : g > 240 ? "asfalto" : "acera";
};
function poblar(m) { // coloca las cosas de un mosaico mirando el suelo
  const L = { palmera: [], arbol: [], coche: [], farola: [] }, c = celdas.get(m.k), [ty, tx] = m.k.split(",").map(Number); let n = (tx * 971 + ty * 7919) % 100000;
  const dentroM = (x, y) => clave(x, y) === m.k, libre = (x, y) => !edificioEn(x, y), pon = (t, x, y, g, e) => L[t].push(x, y, g, e, az(n++), 0);
  for (const [t, x, y, q, w] of c?.vias || []) {
    if (t !== 1 && t !== 2) continue;
    const l = Math.hypot(q - x, w - y); if (l < 8) continue;
    const dx = (q - x) / l, dy = (w - y) / l, g = Math.atan2(dy, dx);
    for (let d = 4; d < l - 3; d += 11) for (const lado of [-1, 1]) {
      const X0 = x + dx * d, Y0 = y + dy * d, nx = -dy * lado, ny = dx * lado, r = az(n++); let a = 1; if (!dentroM(X0, Y0)) continue;
      while (a < 18 && dentroM(X0 + nx * a, Y0 + ny * a) && claseEn(X0 + nx * a, Y0 + ny * a) === "asfalto") a += .5;    // ancho real de la calle
      if (a < 2.5 || a >= 18) continue;
      const bx = X0 + nx * (a + 1.6), by = Y0 + ny * (a + 1.6), k = claseEn(bx, by), hueco = dentroM(bx, by) && libre(bx, by) && k !== "agua" && k !== "asfalto" && k;
      if (hueco && d % 44 < 11) pon("farola", X0 + nx * (a + .7), Y0 + ny * (a + .7), Math.atan2(-ny, -nx), 1);
      else if (hueco && r < .62) k === "hierba" && r < .4 ? pon("arbol", bx, by, r * 50, .9 + r) : pon("palmera", bx, by, r * 50, .75 + r * .6);
      if (a > 4 && t === 2 && az(n++) < .36 && libre(X0 + nx * (a - 1.3), Y0 + ny * (a - 1.3))) pon("coche", X0 + nx * (a - 1.3), Y0 + ny * (a - 1.3), g + (lado < 0 ? Math.PI : 0), 1);
    }
  }
  for (let i = 0; i < 1100; i++) { const x = tx * LADO + az(n++) * LADO, y = ty * LADO + az(n++) * LADO, k = claseEn(x, y), r = az(n++);
    if ((k === "hierba" && r < .62 || k === "arena" && r < .10 || k === "acera" && r < .15) && libre(x, y) && libre(x + 2, y) && libre(x, y + 2)) pon(k === "hierba" && r > .13 ? "arbol" : "palmera", x, y, r * 90, .7 + az(n) * .7); }
  m.cosas = Object.entries(L).filter(([, l]) => l.length).map(([t, l]) => {
    const v = gl.createVertexArray(), P = prog.cosa.p, b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, malla.modelo[t].b);
    for (const [a, s, d] of [["p", 3, 0], ["col", 4, 3]]) { const l2 = gl.getAttribLocation(P, a); gl.enableVertexAttribArray(l2); gl.vertexAttribPointer(l2, s, gl.FLOAT, false, 28, d * 4); }
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.STATIC_DRAW);
    for (const [a, s, d] of [["pos", 4, 0], ["mas", 2, 4]]) { const l2 = gl.getAttribLocation(P, a); if (l2 < 0) continue; gl.enableVertexAttribArray(l2); gl.vertexAttribPointer(l2, s, gl.FLOAT, false, 24, d * 4); gl.vertexAttribDivisor(l2, 1); }
    gl.bindVertexArray(null); return { v, b, n: malla.modelo[t].n, c: l.length / 6 };
  });
}

/* --------------------------------------------------------- suelo por trozos */
const espera = new Map();
window.SUELO = (n, url) => { const im = new Image(); im.onload = () => espera.get(n)?.(im); im.onerror = () => espera.get(n)?.(null); im.src = url; };
function pedirSuelo(k) {
  return new Promise(ok => { const s = document.createElement("script"), fin = im => { espera.delete(k); s.remove(); ok(im); }; espera.set(k, fin); s.src = `calle/suelo/${k}.js`; s.onerror = () => fin(null); document.head.append(s); });
}
async function repasarSuelo() {
  const cx = Math.floor(cam.x / LADO), cy = Math.floor(cam.y / LADO);
  for (const [k, m] of mosaicos) { const [y, x] = k.split(",").map(Number), d = Math.max(Math.abs(x - cx), Math.abs(y - cy)); if (d > 3) { gl.deleteTexture(m.tex); (m.cosas || []).forEach(c => { gl.deleteVertexArray(c.v); gl.deleteBuffer(c.b); }); mosaicos.delete(k); } }
  if (ocupado) return;
  cola = []; for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) { const k = (cy + y) + "," + (cx + x), m = mosaicos.get(k), d = Math.max(Math.abs(x), Math.abs(y)); if (!m) cola.push([Math.hypot(x, y), k]); else if (d < 2 && m.px && !m.cosas) { poblar(m); return; } }
  if (!cola.length) return;
  ocupado = true; const k = cola.sort((a, b) => a[0] - b[0])[0][1], im = await pedirSuelo(k), m = { k, im };
  if (im) {
    const c = document.createElement("canvas"); c.width = c.height = LADO; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, LADO, LADO); m.px = g.getImageData(0, 0, LADO, LADO).data;
    m.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
    if (malla.aniso) gl.texParameterf(gl.TEXTURE_2D, malla.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  mosaicos.set(k, m); ocupado = false;
}

/* ---------------------------------------------------------------- dibujar */
let mvp = new Float32Array(16), ejes = [], campo = [1, 1];
function mirar(w, h) {
  const s = Math.sin(cam.giro), c = Math.cos(cam.giro), sa = Math.sin(cam.alza), ca = Math.cos(cam.alza), f = [s * ca, sa, -c * ca], r = [c, 0, s], u = [-s * sa, ca, c * sa];
  const t = Math.tan(.56) * (w < h ? 1.25 : 1), ax = t * w / h, n = .25, F = 4000; campo = [ax, t]; ejes = [r, u, f];
  const a = (F + n) / (n - F), b = 2 * F * n / (n - F);
  for (let i = 0; i < 3; i++) { mvp[i * 4] = r[i] / ax; mvp[i * 4 + 1] = u[i] / t; mvp[i * 4 + 2] = -f[i] * a; mvp[i * 4 + 3] = f[i]; }
  mvp[12] = 0; mvp[13] = 0; mvp[14] = b; mvp[15] = 0;
}
function proyectar(x, y, h) { const p = [x - cam.x, h - cam.h, y - cam.y], d = i => p[0] * ejes[i][0] + p[1] * ejes[i][1] + p[2] * ejes[i][2], z = d(2); return z < 1 ? null : [(d(0) / z / campo[0] + 1) / 2, (1 - d(1) / z / campo[1]) / 2]; }
function dibujar(t) {
  const dpr = Math.min(devicePixelRatio || 1, 2) * calidad, w = Math.round(lienzo.clientWidth * dpr), h = Math.round(lienzo.clientHeight * dpr); if (!w || !h) return;
  if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
  gl.viewport(0, 0, w, h); mirar(w, h); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  const no = X.S.noche ? 1 : 0, sol = no ? [-.42, .62, -.66] : [.52, .66, .54], lejos = 1020;
  const usar = (k, o = {}) => { const { p, u } = prog[k]; gl.useProgram(p); gl.uniform3f(u.cam, cam.x, cam.h, cam.y); gl.uniform3fv(u.sol, sol); gl.uniform1f(u.noche, no); gl.uniform1f(u.tiempo, t / 1000 % 5000); gl.uniform1f(u.niebla, lejos); if (u.mvp) gl.uniformMatrix4fv(u.mvp, false, mvp); for (const n in o) gl.uniform1f(u[n], o[n]); return u; };
  const cx = Math.floor(cam.x / LADO), cy = Math.floor(cam.y / LADO), cerca = [];
  for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) { // descarta lo que queda a la espalda
    const mx = (cx + x + .5) * LADO - cam.x, my = (cy + y + .5) * LADO - cam.y; if (mx * ejes[2][0] + my * ejes[2][2] > -430 - cam.h) cerca.push([(cy + y) + "," + (cx + x), cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y))]); }
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  let u = usar("cielo"); gl.uniform3fv(u.ej, ejes.flat()); gl.uniform2fv(u.campo, campo); gl.bindVertexArray(malla.pantalla); gl.drawArrays(gl.TRIANGLES, 0, 3);
  // Lo plano va en orden y sin profundidad: así no parpadea
  u = usar("suelo"); gl.bindVertexArray(malla.suelo);
  for (const [k, x, y] of cerca) { const m = mosaicos.get(k); gl.uniform1f(u.hay, m?.tex ? 1 : 0); gl.bindTexture(gl.TEXTURE_2D, m?.tex || malla.nada); gl.uniform2f(u.esq, x * LADO, y * LADO); gl.drawArrays(gl.TRIANGLES, 0, 6); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  usar("via"); gl.bindVertexArray(malla.vias); for (const [k] of cerca) { const c = celdas.get(k); if (c?.vi[1]) gl.drawArrays(gl.TRIANGLES, ...c.vi); }
  const casas = () => { gl.bindVertexArray(malla.casas); for (const [k] of cerca) { const c = celdas.get(k); if (c?.ed[1]) gl.drawArrays(gl.TRIANGLES, ...c.ed); } };
  const cosas = () => { for (const [k, , , d] of cerca) if (d < 2) for (const c of mosaicos.get(k)?.cosas || []) { gl.bindVertexArray(c.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, c.n, c.c); } };
  if (!no) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); usar("casa", { sombra: 1 }); casas(); usar("cosa", { sombra: 1 }); cosas(); gl.disable(gl.STENCIL_TEST); }
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); usar("casa", { sombra: 0 }); casas(); usar("cosa", { sombra: 0 }); cosas(); gl.bindVertexArray(null);
}

/* ---------------------------------------------------------------- moverse */
function mover(dx, dy) { // resbala por las paredes en vez de quedarse clavado
  const ok = (x, y) => { const e = edificioEn(x, y); return !e || cam.h > e.h + 1; }, r = .5, sx = Math.sign(dx) * r, sy = Math.sign(dy) * r; let m = false;
  if (dx && ok(cam.x + dx + sx, cam.y)) { cam.x += dx; m = true; }
  if (dy && ok(cam.x, cam.y + dy + sy)) { cam.y += dy; m = true; }
  cam.x = lim(cam.x, 160 * U + 5, 832 * U - 5); cam.y = lim(cam.y, 160 * U + 5, 800 * U - 5); return m;
}
function paso(t) {
  if (!api.abierta) return;
  cuadro = requestAnimationFrame(paso); const dt = Math.min(.1, (t - antes) / 1000 || 0); antes = t;
  if (!document.hidden && dt > .034) { if (++lentos > 40 && calidad > .5) { calidad -= .2; lentos = 0; } } else lentos = Math.max(0, lentos - 1);
  const k = (...n) => n.some(x => teclas.has(x)), giro = k("arrowright", "e") - k("arrowleft", "q"), av = k("w", "arrowup") - k("s", "arrowdown"), la = k("d") - k("a");
  cam.giro += giro * dt * 1.7;
  if (av || la) { destino = null; const v = (k("shift") ? 32 : 9) * (1 + cam.h / 30) * dt / Math.hypot(av, la), s = Math.sin(cam.giro), c = Math.cos(cam.giro); mover((s * av + c * la) * v, (-c * av + s * la) * v); }
  else if (destino) { const dx = destino.x - cam.x, dy = destino.y - cam.y, d = Math.hypot(dx, dy), v = Math.min(d, Math.max(6, d * 3.2) * dt); if (d < .3 || !mover(dx / d * v, dy / d * v)) destino = null; }
  const meta = ALTURAS[alto][1]; if (Math.abs(meta - cam.h) > .01) { cam.h += (meta - cam.h) * Math.min(1, dt * 4); if (alto === 0 && cam.h < 20) salirDeEdificio(); }
  dibujar(t); marcas(t); if (Math.floor(t / 90) !== Math.floor((t - dt * 1000) / 90)) mapita();
  if (Math.floor(t / 400) !== Math.floor((t - dt * 1000) / 400)) cercanias();
  repasarSuelo();
}
function salirDeEdificio() { // busca en espiral el hueco libre más cercano
  if (!edificioEn(cam.x, cam.y)) return;
  for (let r = 2; r < 260; r += 2) for (let a = 0; a < 6.28; a += .4) { const x = cam.x + Math.cos(a) * r, y = cam.y + Math.sin(a) * r; if (!edificioEn(x, y) && !edificioEn(x + 1.5, y) && !edificioEn(x - 1.5, y)) { cam.x = x; cam.y = y; return; } }
}
function calleCerca(x, y, max) { // punto de calle más cercano y su dirección
  let m = null, D = max; const cx = Math.floor(x / LADO), cy = Math.floor(y / LADO);
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const [t, a, b, c, d] of celdas.get((cy + j) + "," + (cx + i))?.vias || []) {
    if (t === 4 || t === 0) continue; const l = (c - a) ** 2 + (d - b) ** 2 || 1, u = lim(((x - a) * (c - a) + (y - b) * (d - b)) / l, 0, 1), px = a + (c - a) * u, py = b + (d - b) * u, q = Math.hypot(px - x, py - y);
    if (q < D && !edificioEn(px, py)) { D = q; m = { x: px, y: py, giro: Math.atan2(c - a, -(d - b)) }; } }
  return m;
}
/** El mejor sitio para ver un punto: en la calle, a unos 25 m y a ser posible sin nada delante. */
function mirador(x, y) {
  let m = null, D = Infinity; const cx = Math.floor(x / LADO), cy = Math.floor(y / LADO), suyo = edificioEn(x, y);
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const [t, a, b, c, d] of celdas.get((cy + j) + "," + (cx + i))?.vias || []) {
    if (t === 4 || t === 0) continue;
    const l = Math.hypot(c - a, d - b) || 1;
    for (let u = 0; u <= l; u += 6) { const px = a + (c - a) * u / l, py = b + (d - b) * u / l, q = Math.hypot(px - x, py - y);
      if (q > 110 || edificioEn(px, py)) continue;
      let v = Math.abs(q - 25); if (v >= D) continue;
      for (let k = 1; k < 12; k++) { const e = edificioEn(px + (x - px) * k / 12, py + (y - py) * k / 12); if (e && e !== suyo) { v += 45; break; } if (e && q * k / 12 < 14) { v += 25; break; } }
      if (v < D) { D = v; m = { x: px, y: py, giro: 0 }; } } }
  return m;
}
function llevar(x, y, mirando) { // coloca al lado de un punto, en la calle si la hay
  const c = mirando ? mirador(x, y) : calleCerca(x, y, 260); destino = null; Object.assign(cam, c ? { x: c.x, y: c.y, giro: c.giro } : { x, y: y + (mirando ? 14 : 0), giro: 0 }); cam.alza = alto ? -.35 : .04;
  if (alto === 0) salirDeEdificio();
  const d = Math.hypot(x - cam.x, y - cam.y); if (mirando && d > 3) cam.giro = Math.atan2(x - cam.x, -(y - cam.y));
}

/* ---------------------------------------------------- rótulos, fotos y mapita */
let el = {}, rotulos = new Map(), lista = [], fotosDe = "";
function cercanias() {
  const cerca = X.visibles().map(p => ({ p, d: Math.hypot(p.x * U - cam.x, p.y * U - cam.y) })).filter(e => e.d < 650).sort((a, b) => a.d - b.d).slice(0, 26), meta = X.S.jugando && X.parada();
  if (meta) { const i = cerca.findIndex(e => e.p === meta); if (i >= 0) cerca.splice(i, 1); cerca.unshift({ p: meta }); }
  lista = cerca.map(e => e.p);
  for (const [p, n] of rotulos) if (!lista.includes(p)) { n.remove(); rotulos.delete(p); }
  for (const p of lista) if (!rotulos.has(p)) { const n = X.h("button", { class: "marca", title: "Ir hasta aquí", onclick: () => { llevar(p.x * U, p.y * U, true); lienzo.focus(); } }, X.iconoHTML(p.cat), X.h("span", null, p.n), X.h("small")); n.hidden = true; rotulos.set(p, n); el.marcas.append(n); }
  for (const [p, n] of rotulos) n.classList.toggle("meta", p === meta);
  let m = null, D = 1e9; const reales = [];
  for (const p of X.puntos) { const d = Math.hypot(p.x * U - cam.x, p.y * U - cam.y); if (d < D && p.a) { D = d; m = p; } if (p.p && d < 170) reales.push([d, p]); }
  el.donde.textContent = m && D < 900 ? m.a : "Leonida";
  const f = reales.sort((a, b) => a[0] - b[0]).slice(0, 12).map(e => e[1]), c = f.map(p => p.i).join();
  if (c !== fotosDe) { fotosDe = c; el.fotos.hidden = !f.length; el.tira.replaceChildren(...f.map(p => X.h("button", { "aria-label": `Ampliar la foto de ${p.n}`, onclick: () => X.verFoto(p) }, X.h("img", { src: X.foto(p), alt: "", loading: "lazy" }), X.h("span", null, p.n)))); }
}
function marcas() {
  const w = lienzo.clientWidth, h = lienzo.clientHeight, puestas = [];
  for (const p of lista) { const n = rotulos.get(p); if (!n) continue; const x = p.x * U, y = p.y * U, d = Math.hypot(x - cam.x, y - cam.y), q = proyectar(x, y, 3 + Math.min(16, d * .035)); let ok = !!q && q[0] > 0 && q[0] < 1 && q[1] > .08 && q[1] < .95;
    if (ok) { const a = q[0] * w, b = q[1] * h; ok = !puestas.some(k => Math.abs(k[0] - a) < 205 && Math.abs(k[1] - b) < 36); if (ok) { puestas.push([a, b]); n.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) translate(-50%,-50%)`; const t = X.metros(d / U); if (n.lastChild.textContent !== t) n.lastChild.textContent = t; } }
    if (n.hidden === ok) n.hidden = !ok; }
}
const VER = 420; // metros que abarca el mapita
function mapita() {
  const c = el.mapita, L = c.width, g = c.getContext("2d"), e = L / VER, a = (x, y) => [(x - cam.x) * e + L / 2, (y - cam.y) * e + L / 2]; g.fillStyle = "#0a4a78"; g.fillRect(0, 0, L, L);
  for (const m of mosaicos.values()) if (m.im) { const [y, x] = m.k.split(",").map(Number), [i, j] = a(x * LADO, y * LADO); if (i < L && j < L && i + LADO * e > 0 && j + LADO * e > 0) g.drawImage(m.im, i, j, LADO * e + 1, LADO * e + 1); }
  for (const p of lista) { const [i, j] = a(p.x * U, p.y * U); g.beginPath(); g.arc(i, j, 7, 0, 7); g.fillStyle = p.cat.color; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke(); }
  g.save(); g.translate(L / 2, L / 2); g.rotate(cam.giro); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 80, -Math.PI / 2 - .6, -Math.PI / 2 + .6); g.closePath(); g.fillStyle = "#ff4f8b55"; g.fill(); g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 13); g.lineTo(0, 7); g.lineTo(-11, 13); g.closePath(); g.fillStyle = "#ff4f8b"; g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke(); g.restore();
}

/* -------------------------------------------------------------- arranque */
function montar() {
  raiz = document.getElementById("pie"); const h = X.h, bAlto = h("button", { onclick: () => { alto = (alto + 1) % 3; cam.alza = alto ? -.3 : .04; bAlto.textContent = "Altura: " + ALTURAS[alto][0].toLowerCase(); lienzo.focus(); } }, "Altura: a pie");
  const luz = h("button", { onclick: () => { X.luz(); luz.textContent = X.S.noche ? "Ver de día" : "Ver de noche"; lienzo.focus(); } });
  lienzo = h("canvas", { class: "escena", tabindex: 0, "aria-label": "Vista a pie de calle" }); el = { luz, marcas: h("div", { class: "marcas" }), donde: h("div", { class: "donde" }), tira: h("div", { class: "tira" }), mapita: h("canvas", { class: "mapita", width: 368, height: 368, title: "Haz clic para saltar a otro sitio" }), ayuda: h("div", { class: "ayuda3d" }) };
  el.fotos = h("div", { class: "fotos", hidden: true }, h("p", null, "Capturas reales de aquí cerca"), el.tira); const andar = h("button", { class: "andar principal", "aria-label": "Andar" }, "Andar");
  raiz.replaceChildren(lienzo, el.marcas, h("div", { class: "arriba" }, h("button", { onclick: () => api.cerrar() }, "Volver al mapa"), bAlto, luz, el.donde), el.ayuda, el.fotos, el.mapita, andar);
  gl = lienzo.getContext("webgl2", { antialias: true, stencil: true, alpha: false, powerPreference: "high-performance" }); if (!gl) throw new Error("Sin WebGL2");
  for (const k in FUENTES) prog[k] = programa(FUENTES[k]);
  const [E, V] = prepararMundo();
  malla = { aniso: gl.getExtension("EXT_texture_filter_anisotropic"), pantalla: vao(prog.cielo, new Float32Array([-1, -1, 3, -1, -1, 3]), [["p", 2, 0]], 2), suelo: vao(prog.suelo, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), [["p", 2, 0]], 2), casas: vao(prog.casa, E, [["p", 3, 0], ["u", 3, 3]], 6), vias: vao(prog.via, V, [["p", 2, 0], ["u", 3, 2]], 5), modelo: {}, nada: gl.createTexture() };
  gl.bindTexture(gl.TEXTURE_2D, malla.nada); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 90, 146, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const [n, m] of Object.entries(modelos())) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m), gl.STATIC_DRAW); malla.modelo[n] = { b, n: m.length / 7 }; }
  let ini = null, ruedas = 0;
  lienzo.onpointerdown = e => { ini = { x: e.clientX, y: e.clientY, a: e.clientX, b: e.clientY, m: false }; lienzo.setPointerCapture(e.pointerId); lienzo.focus(); el.ayuda.hidden = true; };
  lienzo.onpointermove = e => { if (!ini) return; const f = campo[1] * 2 / lienzo.clientHeight; if (Math.hypot(e.clientX - ini.a, e.clientY - ini.b) > 5) ini.m = true; if (ini.m) { cam.giro -= (e.clientX - ini.x) * f; cam.alza = lim(cam.alza + (e.clientY - ini.y) * f, -1.45, 1.3); } ini.x = e.clientX; ini.y = e.clientY; };
  lienzo.onpointercancel = () => { ini = null; };
  lienzo.onpointerup = e => { const q = ini; ini = null; if (!q || q.m) return; // clic: ir hasta ese punto del suelo
    const i = (e.offsetX / lienzo.clientWidth * 2 - 1) * campo[0], j = (1 - e.offsetY / lienzo.clientHeight * 2) * campo[1], d = [0, 1, 2].map(n => ejes[0][n] * i + ejes[1][n] * j + ejes[2][n]), l = Math.hypot(d[0], d[2]), t = d[1] < -.01 ? Math.min(cam.h * l / -d[1], 160 + cam.h * 5) : 60; destino = { x: cam.x + d[0] / l * t, y: cam.y + d[2] / l * t }; };
  lienzo.addEventListener("wheel", e => { e.preventDefault(); ruedas = lim(-e.deltaY * .12, -30, 30) * (1 + cam.h / 40); destino = { x: (destino?.x ?? cam.x) + Math.sin(cam.giro) * ruedas, y: (destino?.y ?? cam.y) - Math.cos(cam.giro) * ruedas }; }, { passive: false });
  el.mapita.onclick = e => { const f = VER / el.mapita.clientWidth; llevar(cam.x + (e.offsetX * f - VER / 2), cam.y + (e.offsetY * f - VER / 2)); lienzo.focus(); };
  andar.onpointerdown = e => { andar.setPointerCapture(e.pointerId); teclas.add("w"); }; andar.onpointerup = andar.onpointercancel = () => teclas.delete("w");
  addEventListener("keydown", e => { if (!api.abierta || document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === "escape") return api.cerrar(); if (/^(arrow|[wasdqe]$|shift)/.test(k)) { teclas.add(k); el.ayuda.hidden = true; if (k !== "shift") e.preventDefault(); } });
  addEventListener("keyup", e => { const k = e.key.toLowerCase(); teclas.delete(k); if (k === "shift") teclas.delete("shift"); }); addEventListener("blur", () => teclas.clear());
}
const api = {
  abierta: false,
  abrir(x, y, conexion) {
    X = conexion; document.getElementById("pie").hidden = false;
    try { if (!malla.casas) montar(); } catch (e) { document.getElementById("pie").hidden = true; throw e; }
    const punto = X.puntos.some(p => p.x === x && p.y === y); llevar(x * U, y * U, punto); cam.h = ALTURAS[alto][1];
    el.luz.textContent = X.S.noche ? "Ver de día" : "Ver de noche"; el.ayuda.hidden = false; el.ayuda.textContent = matchMedia("(pointer: coarse)").matches ? "Arrastra para mirar. Toca el suelo para ir hasta ahí." : "Arrastra para mirar y haz clic en el suelo para ir hasta ahí. También con WASD o las flechas; con Mayús corres.";
    fotosDe = "-"; api.abierta = true; antes = performance.now(); mirar(1, 1); cercanias(); lienzo.focus(); cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(paso);
  },
  cerrar() { api.abierta = false; teclas.clear(); cancelAnimationFrame(cuadro); raiz.hidden = true; X.alSalir(cam.x / U, cam.y / U); },
  estado: () => ({ cam, mosaicos: mosaicos.size, cosas: [...mosaicos.values()].reduce((s, m) => s + (m.cosas || []).reduce((a, c) => a + c.c, 0), 0), calidad, error: gl?.getError(), celdas }),
  poner(o) { Object.assign(cam, o); }, llevar, cuadro: t => { dibujar(t); marcas(); },
};
return api;
})();
