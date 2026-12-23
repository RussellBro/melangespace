// The ground. Real lunar terrain drawn in WebGL2, with the headline lying in it as ice.
// The pointer moves the sun, a tap sends a seismic ping, and scrolling flies the camera.
(function () {
  var host = document.querySelector('[data-ground]');
  if (!host) return;
  var root = document.documentElement, D = window.DEM;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = matchMedia('(max-width: 760px)').matches;
  var cv = document.createElement('canvas');
  var gl = D && cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { root.classList.add('nogl'); return; }
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);

  /* ---------- terrain: height in km, plus normals, in one float texture ---------- */
  var bin = atob(D.b64), W = D.w, H = D.h, KX = D.km[0], KY = D.km[1], EX = 1.35;
  var h = new Float32Array(W * H), span = (D.hi - D.lo) / 1000 * EX, base = -D.lo / 1000 * EX;
  for (var i = 0; i < W * H; i++) h[i] = ((bin.charCodeAt(i * 2) | bin.charCodeAt(i * 2 + 1) << 8) / 65535) * span - base;
  var tx = new Float32Array(W * H * 4), px = KX / W;
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var o = y * W + x;
    var dx = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) / (2 * px);
    var dy = (h[Math.max(0, y - 1) * W + x] - h[Math.min(H - 1, y + 1) * W + x]) / (2 * px);
    tx[o * 4] = dx; tx[o * 4 + 1] = dy; tx[o * 4 + 2] = h[o]; tx[o * 4 + 3] = 1;
  }

  var VS = `#version 300 es
  precision highp float; precision highp sampler2D;
  layout(location=0) in vec2 a; uniform sampler2D T; uniform mat4 M; uniform vec2 K; uniform vec4 P[3];
  out vec3 w; out float wave;
  void main(){
    vec2 b=a*(.45+.55*a*a); vec2 p=b*K*.5; vec2 uv=vec2(b.x*.5+.5,.5-b.y*.5); float z=texture(T,uv).z; wave=0.;
    for(int i=0;i<3;i++){ if(P[i].w<=0.) continue; float d=distance(p,P[i].xy), r=P[i].z*15.;
      float e=exp(-pow((d-r)/2.1,2.))*P[i].w*exp(-r*.028); wave+=e; z+=e*1.5*sin((d-r)*1.6+1.57); }
    w=vec3(p,z); gl_Position=M*vec4(w,1.);
  }`;
  var FS = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec3 w; in float wave; out vec4 c;
  uniform sampler2D T,X; uniform vec2 K; uniform vec4 box; uniform vec3 sun, eye;
  uniform float near, unk, night, dark, map, ink, intro, fog; uniform int N;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float cell(vec2 k,uint z){ uvec2 q=uvec2(ivec2(k)+4096); uint n=q.x*374761393u+q.y*668265263u+z*2246822519u; n=(n^(n>>13))*1274126177u; n^=n>>16; return float(n&65535u)/65535.; }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(cell(i,0u),cell(i+vec2(1,0),0u),f.x),mix(cell(i+vec2(0,1),0u),cell(i+vec2(1,1),0u),f.x),f.y); }
  vec2 U(vec2 p){ return vec2(p.x/K.x+.5,.5-p.y/K.y); }
  void main(){
    vec4 t=texture(T,U(w.xy)); vec3 n=normalize(vec3(-t.xy,1.));
    // sharp, real shadows: walk toward the sun over the height field
    float s=1., d=near*(1.+.75*cell(floor(gl_FragCoord.xy),9u));
    for(int i=0;i<N;i++){ vec3 q=w+sun*d; if(q.z>3.2||abs(q.x)>K.x*.5||abs(q.y)>K.y*.5) break; float hh=textureLod(T,U(q.xy),clamp(log2(d*.9),0.,3.)).z;
      s=min(s,.5+(q.z-hh)/(d*.035)*.5); if(s<=0.) break; d*=1.14; d+=near*.4; }
    s=clamp(s,0.,1.); float l=max(dot(n,sun),0.)/max(sun.z,.12);
    float lit=s*clamp(l*.62+.1,0.,1.45);
    float g=hash(floor(gl_FragCoord.xy)+.5)-.5;
    vec3 INK=vec3(.075,.012,.0), SP=vec3(1.,.318,.055), HOT=vec3(1.,.62,.3), ICE=vec3(.93,.985,1.);
    vec3 deep=mix(vec3(.36,.062,.0),INK,max(night,dark));
    vec3 top=mix(SP,vec3(.62,.135,.01),night);
    vec3 col=mix(deep,top,smoothstep(0.,.78,lit)); col=mix(col,HOT,smoothstep(.95,1.5,lit)*(1.-night*.6)*.6);
    col=mix(col,mix(INK,mix(SP*.82,INK*3.2,unk),smoothstep(.08,1.05,lit)),dark);
    // the headline: ice in the ground
    vec2 tu=(w.xy-box.xy)/box.zw; tu.y=1.-tu.y; float m=0.;
    if(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.) m=texture(X,tu).r;
    m*=ink*smoothstep(0.,2.5,intro-length(w.xy));
    vec3 ice=ICE*(.8+.2*smoothstep(0.,.5,lit)); ice=mix(ice,vec3(.56,.86,1.),(1.-smoothstep(0.,.35,lit))*.7);
    col=mix(col,ice,m);
    // the survey: stations switch on and the ground around each one is known
    if(map>0.){
      float cs=1.5, best=9., on=0.; vec2 b=floor(w.xy/cs);
      for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 k=b+vec2(x,y); vec2 q=(k+.5+(vec2(cell(k,1u),cell(k,2u))-.5)*.7)*cs;
        float r=.78*cell(k,3u)+.22*clamp(length(q)/40.,0.,1.), age=(map*1.12-r)*7.; if(age<=0.) continue;
        float dd=distance(w.xy,q); best=min(best,dd); on=max(on,(1.-smoothstep(.4,2.5,dd))*min(age,1.));
        on+=.5*exp(-pow((dd-age*1.6)/.12,2.))*exp(-age*1.3); }
      float low=(1.-smoothstep(-3.,.6,w.z));
      float wet=smoothstep(.42,.82,ns(w.xy*.22+3.)*.55+ns(w.xy*.8)*.25+low*.38);
      vec3 known=mix(vec3(.45,.085,.0),SP,smoothstep(0.,.45,wet)); known=mix(known,ICE,smoothstep(.42,.95,wet));
      known*=.72+.4*smoothstep(0.,1.,dot(n,normalize(vec3(-.5,.5,.8))));
      col=mix(col,known,clamp(on,0.,1.)); col=mix(col,INK,(1.-smoothstep(.11,.17,best))); col=mix(col,ICE,(1.-smoothstep(.05,.1,best)));
    }
    col+=ICE*wave*(.32+.5*m);
    col=mix(col,mix(mix(SP,INK,night),INK,dark),smoothstep(.55,1.,length(w.xy/K*2.))*fog);
    c=vec4(col+g*.045,1.);
  }`;
  function sh(t, s) { var q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q);
    if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(q)); return q; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr); gl.useProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { root.classList.add('nogl'); cv.remove(); return; }
  var L = {}; ['near', 'unk', 'T', 'X', 'M', 'K', 'P', 'box', 'sun', 'eye', 'night', 'dark', 'map', 'ink', 'intro', 'fog', 'N'].forEach(function (k) { L[k] = gl.getUniformLocation(pr, k); });

  var gw = phone ? 420 : 660, gh = phone ? 280 : 440, v = new Float32Array((gw + 1) * (gh + 1) * 2), ix = new Uint32Array(gw * gh * 6), k = 0;
  for (y = 0; y <= gh; y++) for (x = 0; x <= gw; x++) { v[k++] = x / gw * 2 - 1; v[k++] = y / gh * 2 - 1; }
  for (k = 0, y = 0; y < gh; y++) for (x = 0; x < gw; x++) { var q = y * (gw + 1) + x; ix.set([q, q + 1, q + gw + 1, q + 1, q + gw + 2, q + gw + 1], k); k += 6; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  function tex(u, mip) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
  tex(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.FLOAT, tx); gl.uniform1i(L.T, 0);
  var near = .12;
  tex(1, true); gl.uniform1i(L.X, 1); gl.uniform2f(L.K, KX, KY); gl.enable(gl.DEPTH_TEST);

  /* ---------- the headline, set to fill the view ---------- */
  var lines = JSON.parse(host.dataset.lines), tall = JSON.parse(host.dataset.tall || host.dataset.lines), zoom = +(host.dataset.zoom || 1);
  var view = { w: 60, h: 34 }, box = [0, 0, 1, 1], ty = document.createElement('canvas');
  function layout() {
    var r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, phone ? 2.4 : 2);
    cv.width = Math.round(cv.clientWidth * dpr * res); cv.height = Math.round(cv.clientHeight * dpr * res);
    var A = cv.clientWidth / cv.clientHeight;
    view.w = Math.min(61, 38 * A) / zoom; view.h = view.w / A;
    var bw = view.w * (A < 1 ? .9 : .94), bh = view.h * (A < 1 ? .72 : .8), set = A < 1.05 ? tall : lines;
    var tw = Math.min(2600, Math.round(cv.clientWidth * .94 * 2)), th = Math.round(tw * bh / bw); ty.width = tw; ty.height = th;
    var c = ty.getContext('2d', { willReadFrequently: false }), best = null;
    ['expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed', 'extra-condensed'].forEach(function (st) {
      var gap = th * .035, sz = set.map(function (s) { c.font = '900 ' + st + ' 200px Archivo, "Arial Black", sans-serif'; var m = c.measureText(s);
        return { s: s, f: st, k: tw / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), a: m.actualBoundingBoxAscent, l: m.actualBoundingBoxLeft }; });
      var tot = sz.reduce(function (a, o) { return a + o.k * o.a; }, 0) + gap * (set.length - 1), miss = Math.abs(Math.log(tot / th));
      if (!best || miss < best.miss) best = { miss: miss, sz: sz, tot: tot, gap: gap };
    });
    var sy = Math.max(.82, Math.min(1.22, th / best.tot)), yy = (th - best.tot * sy) / 2;
    c.fillStyle = '#000'; c.fillRect(0, 0, tw, th); c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
    best.sz.forEach(function (o) { yy += o.k * o.a * sy; c.save(); c.translate(0, yy); c.scale(o.k, o.k * sy); c.font = '900 ' + o.f + ' 200px Archivo, "Arial Black", sans-serif'; c.fillText(o.s, o.l, 0); c.restore(); yy += best.gap * sy; });
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, ty); gl.generateMipmap(gl.TEXTURE_2D);
    box = [-bw / 2, -bh / 2 - view.h * .012, bw, bh]; dirty = true;
  }

  /* ---------- camera and state ---------- */
  function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) for (var i = 0; i < 4; i++) o[c * 4 + r] += a[i * 4 + r] * b[c * 4 + i]; return o; }
  var FOV = 26 * Math.PI / 180, cam = {};
  function camera(tilt, dist, cy, cz, yaw) {
    var ct = Math.cos(tilt), st = Math.sin(tilt), s = Math.sin(yaw), c = Math.cos(yaw), t = [0, cy, cz];
    var f = [s * st, c * st, -ct], r = [c, -s, 0], u = [s * ct, c * ct, st], e = [t[0] - f[0] * dist, t[1] - f[1] * dist, t[2] - f[2] * dist];
    var V = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]), -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]), f[0] * e[0] + f[1] * e[1] + f[2] * e[2], 1]);
    var A = cv.width / cv.height, F = 1 / Math.tan(FOV / 2), n = 1, z = 400;
    cam = { f: f, r: r, u: u, e: e, A: A, F: F };
    return mul(new Float32Array([F / A, 0, 0, 0, 0, F, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]), V);
  }
  var mark = [].slice.call(document.querySelectorAll('[data-at]')), S = { night: root.dataset.mode === 'night' ? 1 : 0, az: 2.35, el: .2, at: 0 };
  var goal = { az: 2.35, el: .2 }, pings = [], intro = still ? 99 : 0, t0 = 0, dirty = true, res = 1, vis = true, touch = matchMedia('(hover: none)').matches;
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function where() { // 0 headline, 1 inside the crater, 2 survey starts, 3 survey done
    if (!mark.length) return 0; var y = innerHeight * .5, pts = mark.map(function (m) { var r = m.getBoundingClientRect(); return [r.top + r.height * (+m.dataset.off || .5), +m.dataset.at]; });
    if (pts[0][0] >= y) return pts[0][1];
    for (var i = 1; i < pts.length; i++) if (pts[i][0] >= y) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
    return pts[pts.length - 1][1];
  }
  function frame(now) {
    raf = 0; if (!vis) return;
    var raw = (now - t0) / 1000, dt = Math.min(.05, raw || .016); t0 = now;
    var tn = root.dataset.mode === 'night' ? 1 : 0, at = where(), ks = still ? 1 : 1 - Math.exp(-dt * 7);
    if (touch) goal.az = 2.35 + Math.min(1.5, scrollY / innerHeight) * 1.1;
    S.night += (tn - S.night) * ks; S.az += (goal.az - S.az) * ks * .7; S.el += (goal.el - S.el) * ks * .7; S.at += (at - S.at) * (still ? 1 : 1 - Math.exp(-dt * 10));
    if (intro < 99) { intro += dt * 24; if (intro > 60) intro = 99; }
    pings = pings.filter(function (p) { p.t += dt; return p.t < 4; });
    var busy = pings.length || intro < 99 || Math.abs(tn - S.night) + Math.abs(goal.az - S.az) + Math.abs(goal.el - S.el) + Math.abs(at - S.at) > .003;
    if (busy || dirty) draw();
    dirty = false; if (busy) kick(); spy(raw, busy);
  }
  function draw() {
    var a = S.at, d1 = ease(a), d2 = ease(a - 1), top = view.h / 2 / Math.tan(FOV / 2), port = cv.width < cv.height;
    var tilt = .34 + (1.2 - .34) * d1 - (1.2 - .1) * d2, dist = top * 1.03 * (1 - d1) + (port ? 46 : 33) * d1; dist += (top * 1.05 - dist) * d2;
    var M = camera(tilt, dist, 1.4 * d1 * (1 - d2), -.6 * d1 * (1 - d2), .5 * d1 * (1 - d2));
    var el = S.el * (1 - .35 * S.night) * (1 - .45 * d1), P = new Float32Array(12);
    pings.slice(-3).forEach(function (p, i) { P.set([p.x, p.y, p.t, Math.min(1, p.t * 6) * Math.max(0, 1 - p.t / 4)], i * 4); });
    gl.viewport(0, 0, cv.width, cv.height); var B = d1 > .5 || S.night > .5 ? [.075, .012, 0] : [1, .318, .055]; gl.clearColor(B[0], B[1], B[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(L.M, false, M); gl.uniform4fv(L.P, P); gl.uniform4fv(L.box, box);
    gl.uniform3f(L.sun, Math.cos(S.az) * Math.cos(el), Math.sin(S.az) * Math.cos(el), Math.sin(el));
    gl.uniform1f(L.near, near); gl.uniform1f(L.night, S.night); gl.uniform1f(L.dark, d1); gl.uniform1f(L.unk, ease((a - 1.15) / .6)); gl.uniform1f(L.map, Math.max(0, Math.min(1, a - 1.75) / 1)); gl.uniform1f(L.ink, 1 - ease(a * 2.4));
    gl.uniform1f(L.intro, intro); gl.uniform1f(L.fog, d1 * (1 - d2)); gl.uniform1i(L.N, phone ? 38 : 48);
    gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0);
  }
  // if a machine struggles, draw fewer pixels; if that doesn't help (a phone in low power mode holds every page at 30 frames), go back to sharp
  var seen = 0, sum = 0, was = 0, settled = false;
  function spy(raw, busy) {
    if (!busy || settled || raw < .004 || raw > .25) return; if (++seen <= 8) return; sum += raw; if (seen < 32) return;
    var mean = sum / 24; seen = sum = 0;
    if (was) { if (mean > was * .88) { res /= .75; settled = true; layout(); } was = 0; }
    else if (mean > .03 && res > .5) { was = mean; res *= .75; layout(); }
  }
  var raf = 0; function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function wake() { dirty = true; if (!raf) { t0 = performance.now(); kick(); } }
  function hit(e) { var r = cv.getBoundingClientRect(), X = ((e.clientX - r.left) / r.width * 2 - 1) * cam.A / cam.F, Y = (1 - (e.clientY - r.top) / r.height * 2) / cam.F;
    var d = [0, 1, 2].map(function (i) { return cam.f[i] + cam.r[i] * X + cam.u[i] * Y; }); if (d[2] > -.05) return null; var t = -cam.e[2] / d[2]; return { x: cam.e[0] + d[0] * t, y: cam.e[1] + d[1] * t, t: 0 }; }
  addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; var x = e.clientX / innerWidth - .5, y = .5 - e.clientY / innerHeight;
    goal.az = Math.PI - .8 - x * 3.4; goal.el = .15 + (y + .5) * .2; if (vis) wake(); }, { passive: true });
  document.addEventListener('click', function (e) { if (!vis || still || e.target.closest('a,button')) return; var r = cv.getBoundingClientRect(); if (e.clientY > r.bottom || e.clientY < r.top) return; var p = hit(e); if (p) { pings.push(p); wake(); } });
  addEventListener('scroll', function () { if (vis) wake(); }, { passive: true }); addEventListener('resize', function () { layout(); wake(); });
  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
  new IntersectionObserver(function (e) { vis = e[0].isIntersecting; if (vis) wake(); }).observe(host);
  document.fonts.load('900 expanded 100px Archivo', 'MELANGE').catch(function () {}).then(function () { return document.fonts.load('900 condensed 100px Archivo', 'MELANGE'); }).catch(function () {}).then(function () { layout(); root.classList.add('gl'); wake(); });

  /* ---------- the sharp ground: the same LOLA map every 30 m, fetched once the page is up ---------- */
  var FW = 2400, FH = 1600, FLO = -2871.52, FQ = .25;
  function sharpen() {
    if (!window.DecompressionStream || gl.getParameter(gl.MAX_TEXTURE_SIZE) < FW) return;
    fetch('assets/ground-30m.bin?v=1').then(function (r) { if (!r.ok) throw 0; return new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); }).then(function (buf) {
      var b = new Uint8Array(buf), n = FW * FH, v = new Int32Array(n), z = new Float32Array(n), kz = FQ / 1000 * EX, k0 = FLO / 1000 * EX, y = 0, t = null, g = 2 * KX / FW;
      if (b.length !== n * 2) return;
      function rows() { seen = sum = 0; // undo the packing a few rows at a time, so scrolling stays smooth
        for (var e = Math.min(FH, y + 100); y < e; y++) for (var x = 0, o = y * FW; x < FW; x++, o++) {
          var c = b[o] | b[o + n] << 8; c = c >>> 1 ^ -(c & 1); v[o] = c + (x ? v[o - 1] : 0) + (y ? v[o - FW] : 0) - (x && y ? v[o - FW - 1] : 0); z[o] = v[o] * kz + k0; }
        if (y < FH) return setTimeout(rows, 0); y = 0; gl.activeTexture(gl.TEXTURE2); t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA16F, FW, FH); normals();
      }
      function normals() { seen = sum = 0;
        var m = Math.min(100, FH - y), a = new Float32Array(FW * m * 4), i = 0;
        for (var e = y + m, y0 = y; y < e; y++) for (var x = 0, o = y * FW; x < FW; x++, o++) {
          a[i++] = (z[x < FW - 1 ? o + 1 : o] - z[x ? o - 1 : o]) / g; a[i++] = (z[y ? o - FW : o] - z[y < FH - 1 ? o + FW : o]) / g; a[i++] = z[o]; a[i++] = 1; }
        gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, FW, m, gl.RGBA, gl.FLOAT, a);
        if (y < FH) return setTimeout(normals, 0);
        var mip = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
        gl.uniform1i(L.T, 2); near = .045; root.classList.add('sharp'); wake();
      }
      rows();
    }).catch(function () {});
  }
  if (document.readyState === 'complete') sharpen(); else addEventListener('load', sharpen);
  window.__ground = { ping: function (x, y) { pings.push({ x: x, y: y, t: 0 }); wake(); }, state: S, skip: function () { intro = 99; wake(); } };
})();
