import React, { useEffect, useRef } from 'react';

interface RoseProps {
    /** 0 = flor sana, 1 = cubierta de moho gris. */
    mold: number;
    /** Giro extra en radianes; cambia con el portal elegido. */
    turn: number;
}

const RINGS = 1200;
const STEPS = 36;
const TAU = Math.PI * 2;

/** Superficie paramétrica de una rosa, con normales y oclusión ambiental por vértice. */
const buildRose = () => {
    const cols = STEPS + 1;
    const count = (RINGS + 1) * cols;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const info = new Float32Array(count * 2); // [altura en el pétalo, oclusión]

    for (let i = 0; i <= RINGS; i++) {
        const t = -TAU + (i / RINGS) * 17 * Math.PI;
        const phi = (Math.PI / 2) * Math.exp(-t / (8 * Math.PI));
        const m = (((3.6 * t) % TAU) + TAU) % TAU;
        const edge = 1 - 0.5 * Math.pow(1.25 * Math.pow(1 - m / Math.PI, 2) - 0.25, 2);
        for (let j = 0; j < cols; j++) {
            const x = j / STEPS;
            const y = 1.95653 * x * x * Math.pow(1.27689 * x - 1, 2) * Math.sin(phi);
            const r = edge * (x * Math.sin(phi) + y * Math.cos(phi));
            const k = i * cols + j;
            pos[k * 3] = r * Math.sin(t);
            pos[k * 3 + 1] = edge * (x * Math.cos(phi) - y * Math.sin(phi)) - 0.28;
            pos[k * 3 + 2] = r * Math.cos(t);
            info[k * 2] = x;
        }
    }

    const index = new Uint32Array(RINGS * STEPS * 6);
    let n = 0;
    for (let i = 0; i < RINGS; i++) {
        for (let j = 0; j < STEPS; j++) {
            const a = i * cols + j;
            const b = a + cols;
            index.set([a, b, a + 1, a + 1, b, b + 1], n);
            n += 6;
        }
    }

    for (let f = 0; f < index.length; f += 3) {
        const a = index[f] * 3, b = index[f + 1] * 3, c = index[f + 2] * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const v of [a, b, c]) { nor[v] += nx; nor[v + 1] += ny; nor[v + 2] += nz; }
    }

    // Oclusión: cuántas direcciones del cielo alcanza a ver cada vértice.
    const DIRS = 48, RES = 110;
    const depth = new Float32Array(RES * RES);
    const cell = new Int32Array(count);
    const dist = new Float32Array(count);
    for (let d = 0; d < DIRS; d++) {
        const up = 0.12 + 0.88 * ((d + 0.5) / DIRS);
        const s = Math.sqrt(1 - up * up), az = d * 2.39996;
        const dx = s * Math.cos(az), dy = up, dz = s * Math.sin(az);
        const rl = Math.hypot(dz, dx) || 1;
        const rx = dz / rl, rz = -dx / rl;
        const qx = dy * rz, qy = dz * rx - dx * rz, qz = -dy * rx;
        depth.fill(-9);
        for (let k = 0; k < count; k++) {
            const px = pos[k * 3], py = pos[k * 3 + 1], pz = pos[k * 3 + 2];
            const u = ((px * rx + pz * rz) / 2.6 + 0.5) * RES | 0;
            const v = ((px * qx + py * qy + pz * qz) / 2.6 + 0.5) * RES | 0;
            cell[k] = Math.min(RES - 1, Math.max(0, v)) * RES + Math.min(RES - 1, Math.max(0, u));
            dist[k] = px * dx + py * dy + pz * dz;
            if (dist[k] > depth[cell[k]]) depth[cell[k]] = dist[k];
        }
        for (let k = 0; k < count; k++) {
            if (depth[cell[k]] - dist[k] < 0.045) info[k * 2 + 1] += 1 / DIRS;
        }
    }
    return { pos, nor, info, index };
};

const VERT = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec2 aInfo;
uniform vec2 uTilt; uniform float uSpin; uniform float uAspect;
out vec3 vObj; out vec3 vNor; out vec3 vView; out vec2 vInfo;
void main(){
  float cs=cos(uSpin), sn=sin(uSpin);
  mat3 ry=mat3(cs,0.,-sn, 0.,1.,0., sn,0.,cs);
  float cx=cos(uTilt.x), sx=sin(uTilt.x), cz=cos(uTilt.y), sz=sin(uTilt.y);
  mat3 rx=mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);
  mat3 rz=mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.);
  mat3 m=rz*rx*ry;
  vec3 p=m*aPos; p.z-=4.2;
  vObj=aPos; vNor=m*aNor; vView=-p; vInfo=aInfo;
  float f=3.5;
  gl_Position=vec4(p.x*f/max(uAspect,1.), p.y*f*min(uAspect,1.), (-p.z-2.)/4.*2.*(-p.z)-(-p.z), -p.z);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vObj; in vec3 vNor; in vec3 vView; in vec2 vInfo;
uniform float uMold; out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec3 v=normalize(vView), n=normalize(vNor);
  if(dot(n,v)<0.) n=-n;
  float ao=smoothstep(.0,.8,vInfo.y);
  vec3 key=normalize(vec3(.55,.8,.6)), fill=normalize(vec3(-.8,.15,.5));
  float d=max(0.,(dot(n,key)+.3)/1.3), f=max(0.,(dot(n,fill)+.4)/1.4);
  float rim=pow(1.-max(dot(n,v),0.),3.);
  float sp=pow(max(dot(n,normalize(key+v)),0.),26.);
  float tip=smoothstep(.55,1.,vInfo.x);
  float vein=ns(vObj*vec3(26.,9.,26.))*.5+ns(vObj*60.)*.2;
  vec3 deep=vec3(.06,.0,.008), red=vec3(.3,.004,.024), glow=vec3(.62,.03,.075);
  vec3 c=mix(deep,red,ao);
  c=mix(c,glow,tip*.28*ao);
  c*=.9+vein*.22;
  vec3 lit=c*(d*1.25+f*.38+.12)*mix(.22,1.,ao);
  lit+=glow*rim*.22*ao+vec3(1.,.72,.72)*sp*.1*ao;
  float spread=ns(vObj*3.2)*.55+ns(vObj*8.)*.3+ns(vObj*22.)*.15;
  float grow=smoothstep(spread-.07,spread+.07,uMold*1.25-.1+(tip-.5)*.12*uMold);
  float fuzz=.78+.34*ns(vObj*90.);
  vec3 grey=vec3(.47,.5,.485)*fuzz*(d*.95+f*.45+.16)*mix(.25,1.,ao)+rim*.1*ao;
  o=vec4(pow(mix(lit,grey,grow),vec3(1./2.2)),1.);
}`;

const Rose: React.FC<RoseProps> = ({ mold, turn }) => {
    const host = useRef<HTMLDivElement>(null);
    const target = useRef({ mold, turn });
    const wake = useRef<() => void>(() => {});

    useEffect(() => {
        target.current = { mold, turn };
        wake.current();
    }, [mold, turn]);

    useEffect(() => {
        const el = host.current;
        if (!el) return;
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
        if (!gl) return; // Sin WebGL el login funciona igual, solo sin la flor.

        const program = gl.createProgram()!;
        for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, src);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
        gl.useProgram(program);

        const rose = buildRose();
        for (const [name, data, size] of [['aPos', rose.pos, 3], ['aNor', rose.nor, 3], ['aInfo', rose.info, 2]] as const) {
            const loc = gl.getAttribLocation(program, name);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rose.index, gl.STATIC_DRAW);
        gl.enable(gl.DEPTH_TEST);
        const u = (name: string) => gl.getUniformLocation(program, name);
        const uTilt = u('uTilt'), uSpin = u('uSpin'), uAspect = u('uAspect'), uMold = u('uMold');
        el.appendChild(canvas);

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const now = { mold: still ? target.current.mold : 1, turn: target.current.turn, px: 0, py: 0 };
        const pointer = { x: 0, y: 0 };
        let frame = 0, last = 0, drift = 0;

        const draw = (time: number) => {
            frame = 0;
            const dt = last ? Math.min((time - last) / 1000, 0.25) : 0;
            last = time;
            const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
            drift += still ? 0 : dt * 0.06;
            now.mold += (target.current.mold - now.mold) * ease(target.current.mold > now.mold ? 2.4 : 1.1);
            now.turn += (target.current.turn - now.turn) * ease(1.8);
            now.px += (pointer.x - now.px) * ease(2);
            now.py += (pointer.y - now.py) * ease(2);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform2f(uTilt, 0.86 + now.py * 0.1, -0.16 - now.px * 0.1);
            gl.uniform1f(uSpin, 0.5 + drift + now.turn + now.px * 0.12);
            gl.uniform1f(uAspect, canvas.width / canvas.height);
            gl.uniform1f(uMold, now.mold);
            gl.drawElements(gl.TRIANGLES, rose.index.length, gl.UNSIGNED_INT, 0);
            if (!still) request();
        };
        const request = () => {
            if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
        };
        wake.current = request;

        const resize = new ResizeObserver(() => {
            const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
            canvas.width = Math.max(1, Math.round(el.clientWidth * ratio));
            canvas.height = Math.max(1, Math.round(el.clientHeight * ratio));
            request();
        });
        resize.observe(el);
        const onMove = (e: PointerEvent) => {
            if (e.pointerType !== 'mouse') return;
            pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
            pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
        };
        const onVisible = () => { last = 0; request(); };
        if (!still) window.addEventListener('pointermove', onMove);
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            wake.current = () => {};
            cancelAnimationFrame(frame);
            frame = -1;
            resize.disconnect();
            window.removeEventListener('pointermove', onMove);
            document.removeEventListener('visibilitychange', onVisible);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            canvas.remove();
        };
    }, []);

    return <div ref={host} className="sl-rose" aria-hidden="true" />;
};

export default Rose;
