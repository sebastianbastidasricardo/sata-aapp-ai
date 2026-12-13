import React, { useEffect, useRef } from 'react';

interface SensorWavesProps {
    /** 0 = todo en orden, 1 = alerta: las curvas pasan a ámbar y rojo. */
    alert: number;
    /** Mezcla de color: 0 esmeralda, 1 azul. Cambia con el portal elegido. */
    tone: number;
}

const VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

// Las mismas curvas con relleno de las tarjetas del panel, apiladas en profundidad.
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uTime, uAlert, uTone; uniform vec2 uPointer;
out vec4 o;
float wave(float x, float i){
  float t=uTime*(.1+.022*i), s=i*1.73;
  return sin(x*1.9+s+t)*.072+sin(x*3.7-s*1.4-t*1.3)*.03+sin(x*.8+s*.6+t*.5)*.06;
}
float base(float i){ return .7-i*.083; }
vec3 tint(float k){
  vec3 green=vec3(.04,.86,.55), blue=vec3(.17,.47,1.), amber=vec3(1.,.6,.12), red=vec3(.96,.2,.25);
  float m=clamp(k+(uTone-.5)*1.1,0.,1.);
  return mix(mix(green,blue,m), mix(amber,red,k), uAlert);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uSize;
  float asp=uSize.x/uSize.y, px=1./uSize.y;
  vec2 p=vec2(uv.x*asp, uv.y)+uPointer*.012;
  vec3 c=mix(vec3(.004,.012,.045),vec3(.012,.05,.12),uv.y);
  c+=tint(1.)*.26*exp(-3.2*length((uv-vec2(.9,1.02))*vec2(1.,1.2)));
  c+=tint(0.)*.1*exp(-3.*length(uv-vec2(0.,.45)));
  for(int n=0;n<6;n++){
    float i=float(n), far=i/5.;
    float y=base(i)+wave(p.x,i);
    float e=.004, slope=(wave(p.x+e,i)-wave(p.x-e,i))/(2.*e);
    float d=(y-p.y)/sqrt(1.+slope*slope);
    vec3 hue=tint(clamp((mod(i,2.)<.5?.08:.92)+.28*sin(p.x*1.5+i*1.7+uTime*.08),0.,1.));
    float under=smoothstep(-px,px,d);
    float fade=exp(-max(d,0.)*9.);
    c=mix(c, mix(vec3(.006,.022,.06), hue*.42, fade*(.55+.4*far)), under*(.78+.17*far));
    // Surcos: líneas finas que siguen la curva, como las camas de un cultivo.
    float row=abs(fract(d*52.)-.5)/52.;
    c+=hue*.15*under*smoothstep(px*1.4,0.,row-.0003)*exp(-max(d-.01,0.)*15.);
    float w=mix(.0011,.0021,far);
    float light=.45+.55*smoothstep(-.4,.6,sin(p.x*1.6-uTime*.35+i*1.9));
    c+=hue*light*(smoothstep(w+px,w,abs(d))*(.55+.45*far)+.3*exp(-abs(d)*70.)+.1*exp(-abs(d)*22.));
    // Un sensor encendido en algunas curvas.
    if(n==1||n==3||n==5){
      float sx=asp*(n==1?.64:n==3?.3:.74);
      vec2 q=vec2(sx, base(i)+wave(sx,i))-p;
      float r=length(q), beat=fract(uTime*.28+i*.31);
      c+=hue*.5*exp(-r*38.);
      c=mix(c, mix(hue,vec3(1.),.25), smoothstep(.0075+px,.0075,r));
      c+=hue*.5*(1.-beat)*smoothstep(px*2.+.001,0.,abs(r-.012-beat*.05));
    }
  }
  c=mix(c, vec3(.005,.018,.05), smoothstep(.27,.02,uv.y)*.8);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
  o=vec4(pow(max(c,0.),vec3(.82)),1.);
}`;

const SensorWaves: React.FC<SensorWavesProps> = ({ alert, tone }) => {
    const host = useRef<HTMLDivElement>(null);
    const target = useRef({ alert, tone });
    const wake = useRef<() => void>(() => {});

    useEffect(() => {
        target.current = { alert, tone };
        wake.current();
    }, [alert, tone]);

    useEffect(() => {
        const el = host.current;
        if (!el) return;
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
        if (!gl) return; // Sin WebGL queda el degradado de login.css.

        const program = gl.createProgram()!;
        for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, src);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.warn('SensorWaves:', gl.getProgramInfoLog(program));
            return;
        }
        gl.useProgram(program);
        const u = (name: string) => gl.getUniformLocation(program, name);
        const uSize = u('uSize'), uTime = u('uTime'), uAlert = u('uAlert'), uTone = u('uTone'), uPointer = u('uPointer');
        el.appendChild(canvas);

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const now = { ...target.current, x: 0, y: 0 };
        const pointer = { x: 0, y: 0 };
        let frame = 0, last = 0, time = 12;

        const draw = (stamp: number) => {
            frame = 0;
            const dt = last ? Math.min((stamp - last) / 1000, 0.25) : 0;
            last = stamp;
            const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
            if (!still) time += dt;
            now.alert += (target.current.alert - now.alert) * ease(3);
            now.tone += (target.current.tone - now.tone) * ease(2.5);
            now.x += (pointer.x - now.x) * ease(2);
            now.y += (pointer.y - now.y) * ease(2);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(uSize, canvas.width, canvas.height);
            gl.uniform1f(uTime, time);
            gl.uniform1f(uAlert, now.alert);
            gl.uniform1f(uTone, now.tone);
            gl.uniform2f(uPointer, now.x, now.y);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            if (!still) request();
        };
        const request = () => {
            if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
        };
        wake.current = request;

        const resize = new ResizeObserver(() => {
            const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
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

    return <div className="sl-scene" aria-hidden="true"><div ref={host} /></div>;
};

export default SensorWaves;
