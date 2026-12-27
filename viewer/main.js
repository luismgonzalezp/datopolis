import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const D = window.CITY, es = D.lang === 'es', $ = id => document.getElementById(id), nf = n => n.toLocaleString(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
document.documentElement.lang = D.lang; document.title = D.title + ' · datopolis';
const pct = i => { const p = 100 * i.count / i.of; return p < 100 && p > 99 ? '>99' : Math.round(p); };
const TX = {
  orphan: i => es ? [`${nf(i.count)} referencias rotas`, `${i.table}.${i.column} apunta a registros de ${i.ref} que no existen`] : [`${nf(i.count)} broken references`, `${i.table}.${i.column} points to ${i.ref} records that do not exist`],
  dupkey: i => es ? [`${nf(i.count)} identificadores repetidos`, `${i.table}.${i.column} debería ser único`] : [`${nf(i.count)} repeated identifiers`, `${i.table}.${i.column} should be unique`],
  total: i => es ? [`${nf(i.count)} totales que no cuadran`, `${i.table}.${i.column} no coincide con la suma de ${i.ref}`] : [`${nf(i.count)} totals that don't add up`, `${i.table}.${i.column} differs from the sum of ${i.ref}`],
  duprow: i => es ? [`${nf(i.count)} posibles duplicados`, `${i.table}: mismo contenido con distinto identificador`] : [`${nf(i.count)} possible duplicates`, `${i.table}: same content under different identifiers`],
  empty: i => es ? [`${pct(i)} % vacío`, `${i.table}.${i.column}: ${nf(i.count)} de ${nf(i.of)} sin dato`] : [`${pct(i)}% empty`, `${i.table}.${i.column}: ${nf(i.count)} of ${nf(i.of)} have no value`],
};
const COL = { orphan: '#ff4b3e', dupkey: '#ff7a2f', total: '#ffc23d', duprow: '#ff7a2f', empty: '#6f7fb5' };
const serious = D.issues.filter(i => i.type !== 'empty');
$('ti').textContent = D.title;
$('sum').textContent = (es ? `${D.tables.length} tablas · ${nf(D.tables.reduce((s, t) => s + t.rows, 0))} registros · ` : `${D.tables.length} tables · ${nf(D.tables.reduce((s, t) => s + t.rows, 0))} rows · `) + (serious.length ? (es ? `${serious.length} ${serious.length === 1 ? 'problema' : 'problemas'}` : `${serious.length} ${serious.length === 1 ? 'problem' : 'problems'}`) : (es ? 'ningún problema en estas comprobaciones' : 'no problems in these checks')) + (D.empty?.length ? (es ? ` · ${D.empty.length} tablas vacías sin dibujar` : ` · ${D.empty.length} empty tables not drawn`) : '');
$('leg').innerHTML = es ? '<b>Manzana</b> = tabla · <b>edificio</b> = columna · <b>altura</b> = valores distintos (escala logarítmica) · <b>ventanas encendidas</b> = datos rellenos · <b>calle</b> = relación<br><b>Fuego</b> = referencias rotas o duplicados · <b>torre inclinada</b> = totales que no cuadran · <b>calle roja cortada</b> = relación rota'
  : '<b>Block</b> = table · <b>building</b> = column · <b>height</b> = distinct values (log scale) · <b>lit windows</b> = filled data · <b>street</b> = relationship<br><b>Fire</b> = broken references or duplicates · <b>leaning tower</b> = totals that don\'t add up · <b>red cut street</b> = broken relationship';

// ---------------------------------------------------------------- trazado
let sd = 9; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
const PITCH = 3.1, side = t => Math.ceil(Math.sqrt(t.cols.length));
const cellSize = Math.max(...D.tables.map(t => side(t) * PITCH + 1.4)), STREET = 6.5, STEP = cellSize + STREET;
const n = D.tables.length, gw = Math.ceil(Math.sqrt(n)), gh = Math.ceil(n / gw), T = D.tables.map((t, i) => ({ ...t, i, cell: i }));
const byName = Object.fromEntries(T.map(t => [t.name, t])), slots = Array.from({ length: gw * gh }, (_, i) => T[i] || null);
const gx = c => c % gw, gz = c => Math.floor(c / gw);
{ // coloca cerca las tablas relacionadas
  const cost = () => { let s = 0; for (const l of D.links) { const a = byName[l.table].cell, b = byName[l.ref].cell; s += Math.abs(gx(a) - gx(b)) + Math.abs(gz(a) - gz(b)); } for (const t of T) s += Math.log10(t.rows + 1) * .06 * Math.hypot(gx(t.cell) - (gw - 1) / 2, gz(t.cell) - (gh - 1) / 2); return s; };
  let c = cost(); for (let k = 0; k < 6000; k++) { const a = Math.floor(rnd() * slots.length), b = Math.floor(rnd() * slots.length), A = slots[a], B = slots[b]; if (a === b) continue; const sw = (x, y) => { slots[a] = x; slots[b] = y; if (x) x.cell = a; if (y) y.cell = b; }; sw(B, A); const m = cost(); if (m <= c || rnd() < .15 * Math.exp(-k / 700)) c = m; else sw(A, B); }
}
for (const t of T) { t.x = (gx(t.cell) - (gw - 1) / 2) * STEP; t.z = (gz(t.cell) - (gh - 1) / 2) * STEP; t.size = side(t) * PITCH + 1.4; }
const R0 = Math.max(gw, gh) * STEP;

// ---------------------------------------------------------------- escena
const R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 1.5)); R.toneMapping = THREE.ACESFilmicToneMapping; document.body.prepend(R.domElement);
const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .5, 900), FOG = new THREE.Color(.030, .022, .075), U = { t: { value: 0 }, fog: { value: FOG }, fd: { value: R0 * 4.2 }, hot: { value: -1 }, crk: { value: cracks() } };
function cracks() { // grietas: bordes de Voronoi, precalculados y repetibles
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), P = Array.from({ length: 34 }, () => [rnd() * N, rnd() * N]);
  for (let i = 0; i < N * N; i++) { let a = 1e9, b = 1e9; for (const p of P) { let u = Math.abs(i % N - p[0]), v = Math.abs((i / N | 0) - p[1]); u = Math.min(u, N - u); v = Math.min(v, N - v); const d = Math.hypot(u, v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } im.data.fill(255 * Math.max(0, 1 - (b - a) / 2.6), i * 4, i * 4 + 3); im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = 1.5; ctl.minDistance = 8; ctl.maxDistance = R0 * 3; ctl.autoRotateSpeed = .45;
const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.3));}`;
S.add(new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: NOISE + `varying vec3 p;void main(){float y=max(p.y,0.);vec3 c=mix(vec3(.030,.022,.075),vec3(.46,.12,.13),smoothstep(0.,.022,y));c=mix(c,vec3(.13,.045,.20),smoothstep(.015,.15,y));c=mix(c,vec3(.018,.024,.085),smoothstep(.10,.45,y));vec2 g=vec2(atan(p.x,p.z)*90.,p.y*140.);vec2 f=fract(g)-.5;float s=step(.985,h1(floor(g)))*smoothstep(.18,.0,length(f))*smoothstep(.12,.4,y);c+=s*.9;if(p.y<0.)c=vec3(.030,.022,.075);gl_FragColor=vec4(c,1.);}` })));
// suelo
{ const g = new THREE.Mesh(new THREE.CircleGeometry(415, 96), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform vec3 fog;uniform float fd;void main(){vec2 g=abs(fract(w.xz/4.)-.5);vec2 a=fwidth(w.xz/4.);float l=1.-min(min((.5-g.x)/a.x,(.5-g.y)/a.y),1.);vec3 c=vec3(.012,.015,.035)+l*vec3(.02,.03,.07);float d=distance(w,cameraPosition);gl_FragColor=vec4(mix(c,fog,1.-exp(-pow(d/fd,2.))),1.);}` })); g.rotation.x = -Math.PI / 2; g.position.y = -.08; S.add(g); }
const pickables = [];
for (const t of T) { const m = new THREE.Mesh(new THREE.BoxGeometry(t.size, .3, t.size), new THREE.MeshBasicMaterial({ color: 0x141a38 })); m.position.set(t.x, .15, t.z); S.add(m);
  const hue = (t.i * .137 + .52) % 1; t.color = new THREE.Color().setHSL(hue, .75, .62); const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: t.color.clone().multiplyScalar(.9) })); e.position.copy(m.position); S.add(e); }

// edificios: uno por columna, en una sola llamada de dibujo
const blds = [], bad = {}; for (const i of D.issues) (bad[i.table + '\0' + i.column] ||= []).push(i.type);
const H = v => 1 + 3.7 * Math.log10(v + 1);
for (const t of T) { const k = side(t), order = t.cols.map((c, i) => i).sort((a, b) => t.cols[b].distinct - t.cols[a].distinct), spots = []; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) spots.push([(a - (k - 1) / 2) * PITCH, (b - (k - 1) / 2) * PITCH]);
  spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); order.forEach((ci, j) => { const c = t.cols[ci], kinds = bad[t.name + '\0' + c.name] || [], w = 1.75 + rnd() * .5; blds.push({ t, c, x: t.x + spots[j][0], z: t.z + spots[j][1], w, d: 1.75 + rnd() * .5, h: H(c.distinct), lit: t.rows ? c.filled / t.rows : 0, kinds, fire: kinds.some(x => ['orphan', 'dupkey', 'duprow'].includes(x)), lean: kinds.includes('total') ? .2 : 0 }); }); }
const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, .5, 0);
{ const at = (name, f, s) => bg.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(blds.flatMap(f)), s)); at('dim', b => [b.w, b.h, b.d], 3); at('dat', (b, i) => [b.lit, rnd() * 99, b.fire ? 1 : 0, i], 4); at('col', b => b.t.color.toArray(), 3); }
const city = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec3 dim,col;attribute vec4 dat;varying vec3 p,nn,c,w;varying vec4 k;
void main(){p=position*dim;nn=normal;c=col;k=dat;w=(instanceMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);}`,
  fragmentShader: NOISE + `varying vec3 p,nn,c,w;varying vec4 k;uniform float t,fd,hot;uniform vec3 fog;uniform sampler2D crk;
void main(){float roof=step(.5,nn.y),sx=step(.5,abs(nn.x));vec3 body=mix(vec3(.010,.014,.036),c*.07,.55)*(.5+.5*sx);
vec2 q=mix(p.xy,p.zy,sx);vec2 g=q/vec2(.33,.46);vec2 id=floor(g),f=fract(g);float win=step(.2,f.x)*step(f.x,.82)*step(.24,f.y)*step(f.y,.76);
float s=k.y+floor(nn.x*3.+nn.z*7.+.5);float r=h1(id+s),b=h1(id+s+50.),on=step(r,k.x);float fl=1.-.6*step(.985,h1(id+s+floor(t*2.)));
vec3 wc=mix(vec3(1.,.58,.22),mix(vec3(.7,.86,1.),c,.4),step(.7,b));wc=mix(wc,vec3(1.,.26,.10),k.z*.7);
vec3 wall=body+win*mix(vec3(.002,.003,.008),wc*(.10+1.5*b*b*b)*fl,on);
float cr=texture2D(crk,q*.16+k.y*.37).r*k.z;wall+=cr*vec3(3.,.42,.07)*(.6+.4*sin(t*3.+k.y+q.y));
vec3 col=mix(wall,c*.05+cr*vec3(.8,.12,.02),roof);col+=c*.05*exp(-w.y*.5);col+=(c*.07+.012)*step(abs(hot-k.w),.5);
float d=distance(w,cameraPosition);gl_FragColor=vec4(mix(col,fog,1.-exp(-pow(d/fd,2.))),1.);}` }), blds.length);
// Los edificios crecen desde aquí y no en el sombreador: escalar allí hacía desaparecer las paredes con Qualcomm + Direct3D 11.
const M = new THREE.Matrix4(), QQ = new THREE.Quaternion(); let grown = false;
const grow = t => { if (grown) return; grown = true; blds.forEach((b, i) => { const x = Math.min(1, Math.max(0, (t - .5 - Math.hypot(b.x, b.z) / R0 * 1.6) / 1.1)); if (x < 1) grown = false; QQ.setFromEuler(new THREE.Euler(0, 0, -b.lean)); M.compose(new THREE.Vector3(b.x, .28, b.z), QQ, new THREE.Vector3(b.w, b.h * Math.max(.001, 1 - (1 - x) ** 3), b.d)); city.setMatrixAt(i, M); b.top = new THREE.Vector3(0, 1, 0).applyMatrix4(M); }); city.instanceMatrix.needsUpdate = true; };
grow(99); city.computeBoundingSphere(); grown = false; city.frustumCulled = false; S.add(city);

// calles = relaciones
const cuts = []; D.links.forEach((l, li) => { const a = byName[l.table], b = byName[l.ref]; if (a === b) return; const off = ((li % 6) - 2.5) * .85, dx = gx(b.cell) - gx(a.cell), dz = gz(b.cell) - gz(a.cell), dirz = dz ? Math.sign(dz) : (gz(a.cell) < gh - 1 ? 1 : -1), zs = a.z + dirz * STEP / 2 + off, ax = a.x + off, bx = b.x + off;
  let pts; if (Math.abs(dz) <= 1) pts = [[ax, a.z + dirz * a.size / 2], [ax, zs], [bx, zs], [bx, b.z + (dz ? -dirz : dirz) * b.size / 2]]; else { const sx = dx ? -Math.sign(dx) : (gx(a.cell) < gw - 1 ? 1 : -1), xs = b.x + sx * STEP / 2 + off; pts = [[ax, a.z + dirz * a.size / 2], [ax, zs], [xs, zs], [xs, b.z + off], [b.x + sx * b.size / 2, b.z + off]]; }
  const P = []; for (const p of pts) if (!P.length || Math.hypot(p[0] - P.at(-1)[0], p[1] - P.at(-1)[1]) > .02) P.push(p);
  const w = .3, pos = [], len = [], sideA = [], idx = []; let L = 0; for (let i = 0; i < P.length - 1; i++) { const [x0, z0] = P[i], [x1, z1] = P[i + 1], q = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / q, uz = (z1 - z0) / q, o = pos.length / 3; for (const [x, z, s, e] of [[x0 - ux * w, z0 - uz * w, 1, 0], [x0 - ux * w, z0 - uz * w, -1, 0], [x1 + ux * w, z1 + uz * w, 1, q], [x1 + ux * w, z1 + uz * w, -1, q]]) { pos.push(x - uz * w * s, .06 + li * .004, z + ux * w * s); len.push(L + e); sideA.push(s); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); L += q; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('l', new THREE.Float32BufferAttribute(len, 1)); g.setAttribute('s', new THREE.Float32BufferAttribute(sideA, 1)); g.setIndex(idx);
  S.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { ...U, L: { value: L }, br: { value: l.broken ? 1 : 0 }, c: { value: a.color } }, vertexShader: 'attribute float l,s;varying float a,b;varying vec3 w;void main(){a=l;b=s;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float a,b;varying vec3 w;uniform float t,L,br,fd;uniform vec3 c,fog;void main(){float m=abs(a-L*.5);if(br>.5&&m<1.1)discard;vec3 k=br>.5?vec3(1.,.12,.06):mix(c,vec3(.6,.8,1.),.3);float e=smoothstep(.55,1.,abs(b));vec3 o=k*(.14+.4*e);float car=fract((a-t*3.4)/5.);float car2=fract((a+t*2.7)/7.);if(br<.5){o+=vec3(1.5,1.25,.9)*step(car,.07)*step(.05,b)*step(b,.6)+vec3(1.5,.2,.12)*step(car2,.05)*step(-.6,b)*step(b,-.05);}else o*=1.2+.9*sin(t*5.);o*=smoothstep(1.4,2.6,t);float d=distance(w,cameraPosition);gl_FragColor=vec4(mix(o,fog,1.-exp(-pow(d/fd,2.))),1.);}` })));
  if (l.broken) { let r = L / 2, s = 0; while (s < P.length - 2) { const q = Math.hypot(P[s + 1][0] - P[s][0], P[s + 1][1] - P[s][1]); if (r <= q) break; r -= q; s++; } const q = Math.hypot(P[s + 1][0] - P[s][0], P[s + 1][1] - P[s][1]); cuts.push(new THREE.Vector3(mix(P[s][0], P[s + 1][0], r / q), .1, mix(P[s][1], P[s + 1][1], r / q))); } });
function mix(a, b, x) { return a + (b - a) * x; }

// fuego y humo
{ const o = [], a = [], src = [...blds.filter(b => b.fire).map(b => [b.top, b.w * .5, 1]), ...cuts.map(c => [c, .5, .55])]; for (const [p, r, s] of src) for (let i = 0; i < 120; i++) { o.push(p.x + (rnd() - .5) * 2 * r, p.y, p.z + (rnd() - .5) * 2 * r); a.push(rnd(), rnd(), s, i < 78 ? 0 : 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, px: { value: 1 } },
    vertexShader: `attribute vec4 a;varying float f,sm;uniform float t,px;void main(){sm=a.w;float sp=mix(1.,.3,sm);f=fract(a.x+t*sp*(.7+.6*a.y));vec3 p=position;float hh=mix(2.6,8.,sm)*a.z;p.y+=f*hh+sm*1.2*a.z;p.x+=sin(t*2.+a.x*40.)*f*.35+sm*f*2.;p.xz+=(position.xz-position.xz)*f;vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=px*a.z*mix(mix(1.5,.25,f),mix(.9,3.4,f),sm)/-v.z;if(t<2.6)gl_PointSize=0.;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying float f,sm;void main(){float d=length(gl_PointCoord-.5)*2.;float k=smoothstep(1.,.0,d);if(sm>.5){float al=k*.16*(1.-f)*smoothstep(0.,.15,f);gl_FragColor=vec4(vec3(.10,.07,.10)*al,al);}else{vec3 c=mix(vec3(1.9,.72,.14),vec3(1.3,.13,.02),f);gl_FragColor=vec4(c*k*k*(1.-f)*.42,0.);}}` })); m.frustumCulled = false; m.renderOrder = 3; S.add(m); m.onBeforeRender = () => { m.material.uniforms.px.value = R.domElement.height * 1.15; };
  const gc = document.createElement('canvas'); gc.width = gc.height = 128; const x = gc.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,80,25,.42)'); gr.addColorStop(1, 'rgba(255,60,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const tx = new THREE.CanvasTexture(gc);
  for (const [p] of src) { const s = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.rotation.x = -Math.PI / 2; s.position.set(p.x, .34, p.z); S.add(s); } }

// rótulos dentro de la escena (salen también si grabas la pantalla)
for (const t of T) { const probs = serious.filter(i => i.table === t.name).length, c = document.createElement('canvas'), x = c.getContext('2d'), f = 'Bahnschrift,"Segoe UI",sans-serif', sub = nf(t.rows) + (es ? ' registros' : ' rows'); x.font = '700 64px ' + f; const w = Math.max(x.measureText(t.name).width, 250) + (probs ? 90 : 0) + 60; c.width = w; c.height = 150;
  x.fillStyle = 'rgba(6,9,26,.78)'; x.beginPath(); x.roundRect(2, 2, w - 4, 146, 26); x.fill(); x.lineWidth = 4; x.strokeStyle = probs ? '#ff5a3c' : '#' + t.color.getHexString(); x.stroke(); x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 64px ' + f; x.fillText(t.name, 28, 55); x.font = '400 40px ' + f; x.fillStyle = '#b9c4e6'; x.fillText(sub, 28, 112); if (probs) { x.fillStyle = '#ff5a3c'; x.beginPath(); x.arc(w - 58, 75, 36, 0, 7); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 48px ' + f; x.fillText(probs, w - 58, 79); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false, toneMapped: false, opacity: 0 })); const mine = blds.filter(b => b.t === t); s.position.set(t.x, Math.max(...mine.map(b => b.h + (b.fire ? 3 : 0))) + 2.6, t.z); s.renderOrder = 9; t.ratio = w / 150; t.sprite = s; t.base = s.position.y; t.up = 0; S.add(s); }

const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .5, .5, 1); comp.addPass(new RenderPass(S, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
const size = () => { const w = innerWidth, h = innerHeight, narrow = w < 760; R.setSize(w, h); comp.setPixelRatio(R.getPixelRatio()); comp.setSize(w, h); cam.aspect = w / h; const pad = document.body.classList.contains('clean') || narrow ? 0 : 330; pad ? cam.setViewOffset(w, h, pad / 2, 0, w, h) : cam.clearViewOffset(); cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

// ---------------------------------------------------------------- cámara, panel y selección
const home = () => { const k = Math.max(1, 1.25 / cam.aspect); return [new THREE.Vector3(R0 * .56 * k, R0 * .39 * k, R0 * .82 * k), new THREE.Vector3(0, R0 * .06, 0)]; };
let fly = null; const goTo = (p, l, d = 1.8) => { fly = { p0: cam.position.clone(), l0: ctl.target.clone(), p, l, d, s: performance.now() }; ctl.autoRotate = false; };
{ const [p, l] = home(); cam.position.set(R0 * 1.5, R0 * 1.25, -R0 * .9); ctl.target.set(0, 0, 0); goTo(p, l, 4.2); }
const focus = i => { const b = blds.find(b => b.t.name === i.table && b.c.name === i.column); U.hot.value = blds.indexOf(b); const L = new THREE.Vector3(b.x, b.h * .68, b.z), far = 17 + b.h * .7, id = blds.indexOf(b), probe = new THREE.Raycaster(), want = b.lean ? 0 : Math.atan2(cam.position.x - b.x, cam.position.z - b.z); let best = null;
  for (let a = 0; a < 24; a++) { const an = want + a * Math.PI / 12, p = new THREE.Vector3(b.x + Math.sin(an) * far, b.h * .75 + 7, b.z + Math.cos(an) * far); let hid = 0; // el ángulo con menos edificios por delante
    for (const y of [.2, .45, .7, .95]) for (const e of [-.4, .4]) { const q = new THREE.Vector3(b.x + Math.cos(an) * e * b.w + Math.sin(b.lean) * b.h * y, b.h * y, b.z - Math.sin(an) * e * b.w); probe.set(p, q.sub(p).normalize()); const f = probe.intersectObject(city)[0]; if (f && f.instanceId !== id) hid++; }
    const score = hid + (1 - Math.cos(an - want)) * (b.lean ? 1.2 : .4); if (!best || score < best.score) best = { score, p }; }
  goTo(best.p, L); };
const panel = $('panel'); panel.innerHTML = `<h2>${es ? 'Qué falla y cómo comprobarlo' : 'What is broken, and how to check it'}</h2>` + (D.issues.length ? '' : `<p>${es ? 'Ninguna de las comprobaciones ha encontrado problemas.' : 'None of the checks found a problem.'}</p>`) + D.issues.map((i, k) => { const [a, b] = TX[i.type](i); return `<button class="i" data-k="${k}" aria-expanded="false" style="--c:${COL[i.type]}"><b>${esc(a)}</b><span>${esc(b)}</span></button><div class="p">${i.rows ? `${es ? `Dónde mirar, en «${esc(i.table)}»` : `Where to look, in “${esc(i.table)}”`}: <b>${es ? 'filas' : 'rows'} ${i.rows.join(', ')}${i.count > i.rows.length ? '…' : ''}</b><br>` : ''}${i.sql ? `${es ? 'Consulta para comprobarlo:' : 'Query to check it:'}<pre>${esc(i.sql)}</pre>` : ''}${i.sample.length ? `${es ? 'Ejemplos' : 'Examples'}: ${esc(i.sample.join(', '))}<br>` : ''}${i.inferred ? (es ? 'Relación deducida por el nombre de la columna.' : 'Relationship inferred from the column name.') : ''}${i.type === 'duprow' ? (es ? 'Revísalo a mano: puede ser legítimo.' : 'Review by hand: it can be legitimate.') : ''}</div>`; }).join('');
const pick = k => { panel.querySelectorAll('.i').forEach(b => { const on = +b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); b.nextElementSibling.classList.toggle('on', on); }); if (k >= 0) focus(D.issues[k]); else U.hot.value = -1; };
let tour = false, stop = 0, next = 0; panel.onclick = e => { const b = e.target.closest('.i'); if (b) { tour = false; labels(); pick(b.classList.contains('on') ? -1 : +b.dataset.k); } };
const labels = () => { $('btour').textContent = tour ? (es ? '■ Parar' : '■ Stop') : (es ? '▶ Recorrido' : '▶ Tour'); $('bclean').textContent = es ? 'Vista limpia (H)' : 'Clean view (H)'; }; labels();
$('btour').onclick = () => { tour = !tour; stop = 0; next = 0; labels(); if (!tour) { pick(-1); goTo(...home()); } };
const clean = () => { document.body.classList.toggle('clean'); size(); }; $('bclean').onclick = clean; addEventListener('keydown', e => { if (e.key === 'h' || e.key === 'H') clean(); if (e.key === 'Escape') { tour = false; labels(); pick(-1); goTo(...home()); } });
const ray = new THREE.Raycaster(), tip = $('tip'); let mx = null; R.domElement.addEventListener('pointermove', e => { mx = e; }); R.domElement.addEventListener('pointerleave', () => { mx = null; tip.style.display = 'none'; }); ctl.addEventListener('start', () => { fly = null; tour = false; ctl.autoRotate = false; labels(); });
const hover = () => { if (!mx || mx.buttons) return; ray.setFromCamera(new THREE.Vector2(mx.clientX / innerWidth * 2 - 1, 1 - mx.clientY / innerHeight * 2), cam); const h = ray.intersectObject(city)[0]; if (!h) { tip.style.display = 'none'; return; } const b = blds[h.instanceId], pc = b.lit * 100; tip.innerHTML = `<b>${esc(b.t.name)}.${esc(b.c.name)}</b><br>${nf(b.c.distinct)} ${es ? 'valores distintos' : 'distinct values'}<br>${pc < 100 && pc > 99.9 ? '>99.9' : Math.round(pc * 10) / 10}% ${es ? 'relleno' : 'filled'}`; tip.style.display = 'block'; tip.style.left = Math.min(mx.clientX + 14, innerWidth - 290) + 'px'; tip.style.top = Math.min(mx.clientY + 14, innerHeight - 90) + 'px'; mx = null; };
let t0 = performance.now(); window.cityDebug = { calls: () => R.info.render.calls, skip: s => { t0 -= s * 1000; if (fly) fly.s -= s * 1000; }, pick };
R.setAnimationLoop(() => { const now = performance.now(), t = (now - t0) / 1000; U.t.value = t; grow(t);
  if (fly) { let x = Math.min(1, (now - fly.s) / 1000 / fly.d); x = x * x * x * (x * (x * 6 - 15) + 10); cam.position.lerpVectors(fly.p0, fly.p, x); ctl.target.lerpVectors(fly.l0, fly.l, x); if (x >= 1) { fly = null; ctl.autoRotate = true; } }
  if (tour && now > next) { if (stop < serious.length) { pick(D.issues.indexOf(serious[stop++])); next = now + 5000; } else { tour = false; labels(); pick(-1); goTo(...home(), 2.5); } }
  ctl.update(); hover();
  const placed = [], tan = Math.tan(cam.fov * Math.PI / 360); // rótulos: el más cercano manda; los demás suben para no taparse
  for (const o of T.map(q => ({ q, d: cam.position.distanceTo(q.sprite.position) })).sort((a, b) => a.d - b.d)) { const { q, d } = o, s = q.sprite, h = d * (cam.aspect < .8 ? .03 : .042), hh = h / (2 * tan * d) * 2, ww = hh * q.ratio / cam.aspect;
    s.position.y = q.base; const v = s.position.clone().project(cam); let y = v.y; for (let k = 0; k < 6; k++) { const c = placed.find(c => Math.abs(c.x - v.x) < (c.w + ww) / 2 && Math.abs(c.y - y) < (c.h + hh) / 2 * 1.06); if (!c) break; y = c.y + (c.h + hh) / 2 * 1.08; }
    if (v.z < 1) placed.push({ x: v.x, y, w: ww, h: hh }); q.up += ((y - v.y) * tan * d - q.up) * .15; s.position.y = q.base + q.up; s.scale.set(h * q.ratio, h, 1); s.material.opacity = Math.min(1, Math.max(0, t - 2.2)) * Math.min(1, Math.max(.12, (d - 9) / 14)); }
  comp.render(); });
