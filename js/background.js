/* Animated background: WebGL aurora + morphing 3D particles + circuit pulses */
(() => {
  'use strict';
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth < 800;
  const make = id => {
    const c = document.createElement('canvas');
    c.id = id; c.className = 'bg'; c.setAttribute('aria-hidden', 'true');
    document.body.prepend(c);
    return c;
  };
  const fx = make('fx'), aurora = make('aurora'); // aurora sits underneath
  const ctx = fx.getContext('2d');
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let W = 0, H = 0, time = 0, last = 0, frame = 0;
  let paused = calm;
  try { if (localStorage.getItem('motion') === 'off') paused = true; } catch (e) {}

  /* ---------- aurora shader ---------- */
  const gl = aurora.getContext('webgl', { antialias: false });
  let uTime, uRes, uMouse, uLight;
  if (gl) {
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform float t, light; uniform vec2 res, mouse;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+7.1;a*=.5;}return v;}
      void main(){
        vec2 uv=gl_FragCoord.xy/res.y;
        vec2 q=vec2(fbm(uv*1.6+t*.05),fbm(uv*1.6-t*.04+4.));
        float n=fbm(uv*2.+q*2.2+mouse*.15);
        vec3 dark=vec3(.025,.027,.07);
        dark=mix(dark,vec3(.27,.13,.62),smoothstep(.35,.85,n));
        dark=mix(dark,vec3(.02,.46,.6),smoothstep(.45,.95,q.x)*.65);
        dark=mix(dark,vec3(.68,.12,.46),smoothstep(.55,.95,q.y)*.45);
        vec3 pale=mix(vec3(.96,.96,.99),vec3(.78,.76,.98),smoothstep(.35,.85,n));
        pale=mix(pale,vec3(.74,.92,.97),smoothstep(.45,.95,q.x)*.6);
        gl_FragColor=vec4(mix(dark*.8,pale,light),1.);
      }`));
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      [uTime, uRes, uMouse, uLight] = ['t', 'res', 'mouse', 'light'].map(n => gl.getUniformLocation(prog, n));
    }
  }

  /* ---------- 3D shapes built from particles ---------- */
  const N = small ? 500 : 1100;
  const rand = () => Math.random() * 2 - 1;
  const build = fn => Array.from({ length: N }, (_, i) => fn(i, i / N));
  const shapes = {
    sphere: build((i, f) => {
      const y = 1 - 2 * f, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }),
    torus: build((i, f) => {
      const u = f * Math.PI * 2, v = i * 2.39996, r = .85 + .33 * Math.cos(v);
      return [r * Math.cos(u), .33 * Math.sin(v), r * Math.sin(u)];
    }),
    cube: build(i => {
      const p = [rand(), rand(), rand()].map(v => v * .78);
      // snap two axes so points sit on the edges
      p[(i + 1) % 3] = Math.random() < .5 ? -.78 : .78;
      p[(i + 2) % 3] = Math.random() < .5 ? -.78 : .78;
      return p;
    }),
    chip: build(i => {
      if (i % 3) return [rand() * .7, rand() * .08, rand() * .7];
      const side = i % 4, pin = (Math.floor(Math.random() * 7) - 3) * .18, out = .75 + Math.random() * .4;
      return side < 2 ? [side ? out : -out, 0, pin] : [pin, 0, side === 2 ? out : -out];
    }),
    wave: build((i, f) => {
      const cols = 40, x = (i % cols) / (cols - 1) * 2.6 - 1.3, z = Math.floor(i / cols) / (N / cols) * 2.2 - 1.1;
      return [x, Math.sin(x * 3.2) * Math.cos(z * 3) * .3, z];
    })
  };
  const order = ['sphere', 'torus', 'cube', 'chip', 'wave'];
  const startAt = { 'work.html': 2, 'services.html': 3, 'about.html': 1, 'contact.html': 4 }[location.pathname.split('/').pop()] || 0;
  const dots = shapes[order[startAt]].map(p => p.slice());

  /* ---------- circuit traces ---------- */
  let traces = [];
  const buildTraces = () => {
    traces = Array.from({ length: small ? 7 : 16 }, (_, i) => {
      const left = i % 2 === 0;
      let x = left ? 0 : W, y = Math.random() * H;
      const dir = left ? 1 : -1, pts = [[x, y]];
      const a = 40 + Math.random() * W * .14, d = (Math.random() < .5 ? -1 : 1) * (30 + Math.random() * 60);
      x += dir * a; pts.push([x, y]);
      x += dir * Math.abs(d); y += d; pts.push([x, y]);
      x += dir * (30 + Math.random() * W * .1); pts.push([x, y]);
      let len = 0;
      const seg = pts.slice(1).map((p, k) => {
        const l = Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]); len += l; return l;
      });
      return { pts, seg, len, speed: 60 + Math.random() * 90, offset: Math.random() * 500 };
    });
  };
  const along = (tr, d) => {
    for (let k = 0; k < tr.seg.length; k++) {
      if (d <= tr.seg[k]) {
        const [a, b] = [tr.pts[k], tr.pts[k + 1]], f = d / tr.seg[k];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      d -= tr.seg[k];
    }
    return tr.pts[tr.pts.length - 1];
  };

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    fx.width = W * dpr; fx.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    aurora.width = Math.ceil(W / 3); aurora.height = Math.ceil(H / 3); // low-res = fast and soft
    if (gl) gl.viewport(0, 0, aurora.width, aurora.height);
    buildTraces();
  };

  const draw = dt => {
    const light = root.dataset.theme === 'light';
    pointer.x += (pointer.tx - pointer.x) * .05;
    pointer.y += (pointer.ty - pointer.y) * .05;

    if (gl && uTime) {
      gl.uniform1f(uTime, time);
      gl.uniform1f(uLight, light ? 1 : 0);
      gl.uniform2f(uRes, aurora.width, aurora.height);
      gl.uniform2f(uMouse, pointer.x, pointer.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    ctx.clearRect(0, 0, W, H);

    // circuits with travelling signals
    const trace = light ? '79,62,190' : '110,200,255';
    traces.forEach(tr => {
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${trace},.16)`;
      ctx.beginPath(); tr.pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.stroke();
      const end = tr.pts[tr.pts.length - 1];
      ctx.beginPath(); ctx.arc(end[0], end[1], 3.5, 0, 7); ctx.stroke();
      const head = (time * tr.speed + tr.offset) % (tr.len + 200);
      for (let j = 0; j < 14; j++) {
        const d = head - j * 4;
        if (d < 0 || d > tr.len) continue;
        const [x, y] = along(tr, d);
        ctx.fillStyle = `rgba(${trace},${(1 - j / 14) * .85})`;
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    });

    // morphing 3D particle shape
    const target = shapes[order[(startAt + Math.floor(time / 7)) % order.length]];
    const ease = 1 - Math.pow(.04, dt);
    const ry = time * .25 + pointer.x * .8 + scrollY * .002;
    const rx = .45 + pointer.y * .5;
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    const scale = Math.min(W, H) * (small ? .45 : .5);
    const ox = small ? W / 2 : W * .66, oy = H * .5;
    const fade = Math.max(small ? .25 : .35, 1 - scrollY / (H * 1.4));
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
    dots.forEach((p, i) => {
      for (let k = 0; k < 3; k++) p[k] += (target[i][k] - p[k]) * ease;
      const x = p[0] * cy + p[2] * sy, z = p[2] * cy - p[0] * sy;
      const y = p[1] * cx - z * sx, depth = p[1] * sx + z * cx;
      const persp = 3 / (3 - depth);
      const size = Math.max(.6, (depth + 1.6) * 1.25);
      const hue = 185 + (i / N) * 120;
      ctx.fillStyle = `hsla(${hue},95%,${light ? 42 : 68}%,${Math.min(1, (depth + 1.7) / 2.4) * fade})`;
      ctx.fillRect(ox + x * scale * persp, oy + y * scale * persp, size, size);
    });
    ctx.globalCompositeOperation = 'source-over';
  };

  const loop = now => {
    const dt = Math.max(0, Math.min((now - last) / 1000, .05));
    last = now; time += dt;
    draw(dt);
    frame = requestAnimationFrame(loop);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (!paused && !document.hidden) frame = requestAnimationFrame(loop);
  };

  const button = document.getElementById('motion');
  const label = () => {
    root.classList.toggle('still', paused);
    button.textContent = paused ? '▶' : '❚❚';
    button.setAttribute('aria-pressed', paused);
    button.setAttribute('aria-label', paused ? 'Play background animation' : 'Pause background animation');
  };
  button.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('motion', paused ? 'off' : 'on'); } catch (e) {}
    label(); run();
  });

  addEventListener('resize', () => { resize(); draw(0); });
  addEventListener('scroll', () => { if (paused) draw(0); }, { passive: true });
  addEventListener('pointermove', e => {
    pointer.tx = e.clientX / W - .5; pointer.ty = e.clientY / H - .5;
    document.querySelectorAll('.card:hover, .tile:hover').forEach(el => {
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty('--x', x + 'px'); el.style.setProperty('--y', y + 'px');
      if (!paused && e.pointerType === 'mouse' && !el.matches('form')) {
        el.style.transform = `perspective(800px) rotateX(${(.5 - y / r.height) * 7}deg) rotateY(${(x / r.width - .5) * 7}deg)`;
        el.onpointerleave = () => { el.style.transform = ''; };
      }
    });
  }, { passive: true });
  document.addEventListener('visibilitychange', run);
  new MutationObserver(() => draw(0)).observe(root, { attributeFilter: ['data-theme'] });

  resize(); label(); draw(0); run();
})();
