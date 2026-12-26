'use strict';
// The website's 3D scenes, drawn directly with the browser's own WebGL.
// Every shape is made here; the only files used are pictures of this site.
(function () {
  var page = document.documentElement;
  if (!page.classList.contains('three')) return;

  // ---- Small tools ----
  var PI = Math.PI, TAU = PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function ramp(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function out(t) { t = 1 - clamp(t, 0, 1); return 1 - t * t * t * t; }
  function hex(c) { var n = parseInt(c, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  var NIGHT = hex('130e45'), DAY = hex('f3f4f8');
  var RING = [hex('ffb020'), hex('ff6a5a'), hex('7b5cff'), hex('3d84ff')];

  // Matrices are lists of 16 numbers, column by column.
  function times(a, b) {
    var m = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return m;
  }
  function place(x, y, z, rx, ry, rz, sx, sy, sz) {
    var a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    if (sy === undefined) sy = sz = sx;
    return new Float32Array([
      (c * e + d * b * f) * sx, a * f * sx, (-d * e + c * b * f) * sx, 0,
      (-c * f + d * b * e) * sy, a * e * sy, (d * f + c * b * e) * sy, 0,
      d * a * sz, -b * sz, c * a * sz, 0, x, y, z, 1]);
  }
  function lens(angle, aspect, near, far) {
    var f = 1 / Math.tan(angle / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  }

  // ---- Shapes: lists of point, normal and picture position ----
  function outline(w, h, r, n) {
    var p = [];
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(function (q) {
      for (var i = 0; i <= n; i++) {
        var a = (q[2] + i / n) * PI / 2;
        p.push([q[0] * (w / 2 - r) + Math.cos(a) * r, q[1] * (h / 2 - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
      }
    });
    return p;
  }
  function sheet(w, h, r) { // a flat plate with round corners
    var v = [0, 0, 0, 0, 0, 1, .5, .5], ix = [], o = outline(w, h, r, 10);
    o.forEach(function (p, i) {
      v.push(p[0], p[1], 0, 0, 0, 1, p[0] / w + .5, .5 - p[1] / h);
      ix.push(0, i + 1, (i + 1) % o.length + 1);
    });
    return { v: v, i: ix };
  }
  function slab(w, h, r, depth, edge) { // a thick plate with soft edges
    var v = [], ix = [], o = outline(w, h, r, 10), n = 8, len = o.length;
    for (var k = 0; k <= n; k++) {
      var a = (k / n - .5) * PI, inset = edge * (1 - Math.cos(a));
      var z = Math.sin(a) * edge + (k < n / 2 ? -1 : k > n / 2 ? 1 : 0) * (depth / 2 - edge);
      o.forEach(function (p) {
        v.push(p[0] - p[2] * inset, p[1] - p[3] * inset, z, p[2] * Math.cos(a), p[3] * Math.cos(a), Math.sin(a), 0, 0);
      });
      if (k) for (var i = 0; i < len; i++) {
        var j = (i + 1) % len, q = (k - 1) * len, t = k * len;
        ix.push(q + i, q + j, t + j, q + i, t + j, t + i);
      }
    }
    [-1, 1].forEach(function (s) {
      var at = v.length / 8;
      v.push(0, 0, s * depth / 2, 0, 0, s, 0, 0);
      o.forEach(function (p, i) {
        v.push(p[0] - p[2] * edge, p[1] - p[3] * edge, s * depth / 2, 0, 0, s, 0, 0);
        ix.push(at, at + 1 + i, at + 1 + (i + 1) % len);
      });
    });
    return { v: v, i: ix };
  }
  function box() { // stands on the ground, one unit each way
    var v = [], ix = [];
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(function (n) {
      var at = v.length / 8, s = n[0] + n[1] + n[2], t = n[0] ? [0, 0, -s] : [1, 0, 0], u = n[1] ? [0, 0, -s] : [0, 1, 0];
      if (n[2]) t = [s, 0, 0];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        v.push((n[0] + t[0] * c[0] + u[0] * c[1]) / 2, (n[1] + t[1] * c[0] + u[1] * c[1]) / 2 + .5, (n[2] + t[2] * c[0] + u[2] * c[1]) / 2, n[0], n[1], n[2], (c[0] + 1) / 2, (1 - c[1]) / 2);
      });
      ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
    return { v: v, i: ix };
  }
  function cone(n, flat) { // a pyramid (n = 4) or a round spike
    var v = [], ix = [];
    for (var i = 0; i < n; i++) {
      var a = (i + .5) / n * TAU, b = (i + 1.5) / n * TAU, m = (a + b) / 2, k = flat ? Math.SQRT1_2 : .5, at = v.length / 8;
      v.push(Math.cos(a) * k, 0, -Math.sin(a) * k, Math.cos(m) * .8, .6, -Math.sin(m) * .8, 0, 0,
        Math.cos(b) * k, 0, -Math.sin(b) * k, Math.cos(m) * .8, .6, -Math.sin(m) * .8, 0, 0,
        0, 1, 0, Math.cos(m) * .8, .6, -Math.sin(m) * .8, 0, 0);
      ix.push(at, at + 1, at + 2);
    }
    return { v: v, i: ix };
  }
  function ball() {
    var v = [], ix = [], A = 20, B = 12;
    for (var i = 0; i <= A; i++) for (var j = 0; j <= B; j++) {
      var a = i / A * TAU, b = j / B * PI, x = Math.cos(a) * Math.sin(b), y = Math.cos(b), z = Math.sin(a) * Math.sin(b);
      v.push(x / 2, y / 2 + .5, z / 2, x, y, z, 0, 0);
      if (i < A && j < B) { var q = i * (B + 1) + j, t = q + B + 1; ix.push(q, t, q + 1, t, t + 1, q + 1); }
    }
    return { v: v, i: ix };
  }
  function drum() { // a round plate; its top carries a picture, north to the back
    var v = [], ix = [], n = 72;
    for (var i = 0; i <= n; i++) {
      var a = i / n * TAU, x = Math.cos(a), z = Math.sin(a);
      v.push(x, 0, z, x, 0, z, 0, 0, x, 1, z, x, 0, z, 0, 0, x, 1, z, 0, 1, 0, x / 2 + .5, z / 2 + .5);
      if (i < n) { var q = i * 3, t = q + 3; ix.push(q, t, q + 1, t, t + 1, q + 1, (n + 1) * 3, q + 2, t + 2); }
    }
    v.push(0, 1, 0, 0, 1, 0, .5, .5);
    return { v: v, i: ix };
  }

  // ---- Drawing ----
  var SOLID_V = '#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 t;' +
    'uniform mat4 P,V,M;out vec3 N,W;out vec2 T;void main(){vec4 w=V*M*vec4(p,1.);W=w.xyz;N=mat3(V)*mat3(M)*n;T=t;gl_Position=P*w;}';
  var SOLID_F = '#version 300 es\nprecision highp float;in vec3 N,W;in vec2 T;uniform vec3 C;uniform float K,A,G;uniform sampler2D X;out vec4 o;' +
    'void main(){if(K==3.){float d=length(T-.5)*2.;float a=A*pow(max(0.,1.-d),2.);o=vec4(C*a,a);return;}' +
    'vec3 e=normalize(-W),m=normalize(N);if(dot(m,e)<0.)m=-m;vec3 r=reflect(-e,m),L=normalize(vec3(.45,.8,.65));' +
    'vec3 c=K>0.?texture(X,T).rgb:C;' +
    // A phone screen gives its own light; one soft streak slides across it.
    'if(K==2.){float s=T.x*.8+T.y*.5+r.x*1.7;c+=.10*smoothstep(.55,.75,s)*(1.-smoothstep(.95,1.15,s));o=vec4(c,1.)*A;return;}' +
    'float d=max(dot(m,L),0.),h=pow(max(dot(r,L),0.),24.),f=pow(1.-max(dot(m,e),0.),3.);' +
    'float sky=smoothstep(-.2,.9,r.y)*.35+smoothstep(.55,.8,r.x)*.55+smoothstep(.6,.85,-r.x)*.4;' +
    'c=c*mix(vec3(.8,.78,.93),vec3(1.06),d)+G*(sky*vec3(.75,.74,1.)+h)+(.12+G*.3)*f;o=vec4(c,1.)*A;}';
  function Stage(canvas) {
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no 3D');
    this.gl = gl; this.canvas = canvas; this.slow = 0; this.sharp = Math.min(devicePixelRatio || 1, innerWidth < 860 ? 2 : 1.75);
    this.solid = this.program(SOLID_V, SOLID_F, ['P', 'V', 'M', 'C', 'K', 'A', 'G']);
    this.pictures = {};
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.blank = this.texture(new Uint8Array([19, 14, 69, 255]));
  }
  Stage.prototype = {
    program: function (v, f, names) {
      var gl = this.gl, p = gl.createProgram();
      [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) {
        var h = gl.createShader(s[0]); gl.shaderSource(h, s[1]); gl.compileShader(h);
        gl.attachShader(p, h);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('3D program failed');
      var u = { program: p };
      names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
      return u;
    },
    texture: function (bytes) {
      var gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return t;
    },
    // Loads a picture; until it arrives the shape shows plain night blue.
    picture: function (src) {
      var me = this, gl = this.gl, held = this.pictures[src];
      if (held) return held.t;
      held = this.pictures[src] = { t: this.texture(new Uint8Array([19, 14, 69, 255])), ready: false };
      var i = new Image();
      i.src = src;
      i.decode().then(function () { return createImageBitmap(i); }).then(function (i) {
        if (gl.isContextLost()) return;
        gl.bindTexture(gl.TEXTURE_2D, held.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var fine = gl.getExtension('EXT_texture_filter_anisotropic');
        if (fine) gl.texParameteri(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        i.close(); held.ready = true;
      }).catch(function () { /* the plain colour stays */ });
      return held.t;
    },
    ready: function (src) { return this.pictures[src] && this.pictures[src].ready; },
    mesh: function (shape) {
      var gl = this.gl, a = gl.createVertexArray();
      gl.bindVertexArray(a);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.v), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(shape.i), gl.STATIC_DRAW);
      [[3, 0], [3, 12], [2, 24]].forEach(function (s, i) {
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s[0], gl.FLOAT, false, 32, s[1]);
      });
      return { a: a, n: shape.i.length };
    },
    // Fits the canvas and clears it. The view is 5.04 units high at the middle.
    begin: function (tilt, far) {
      var gl = this.gl, c = this.canvas, w = Math.round(c.clientWidth * this.sharp), h = Math.round(c.clientHeight * this.sharp);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      this.wide = 5.04 * w / Math.max(h, 1);
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.P = lens(35 * PI / 180, w / Math.max(h, 1), .1, 60);
      this.V = times(place(0, 0, -(far || 8), 0, 0, 0, 1), place(0, 0, 0, tilt || 0, 0, 0, 1));
      gl.useProgram(this.solid.program);
      gl.uniformMatrix4fv(this.solid.P, false, this.P); gl.uniformMatrix4fv(this.solid.V, false, this.V);
    },
    // kind: 0 plain, 1 picture, 2 lit screen, 3 soft shadow
    draw: function (mesh, m, colour, kind, picture, gloss, alpha) {
      var gl = this.gl, s = this.solid;
      gl.uniformMatrix4fv(s.M, false, m); gl.uniform3fv(s.C, colour || NIGHT);
      gl.uniform1f(s.K, kind || 0); gl.uniform1f(s.G, gloss || 0); gl.uniform1f(s.A, alpha === undefined ? 1 : alpha);
      if (picture) gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.bindVertexArray(mesh.a); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0);
    },
    // A slow device gets a slightly softer picture instead of a slow page.
    pace: function (ms) {
      this.slow = ms > 24 ? this.slow + 1 : Math.max(0, this.slow - .5);
      if (this.slow > 24 && this.sharp > .7) { this.sharp = Math.max(.7, this.sharp * .75); this.slow = 0; }
    }
  };

  // The phone: body, glass and lit screen.
  function Phone(s) {
    this.s = s;
    this.body = s.mesh(slab(1.09, 2.193, .18, .13, .05));
    this.glass = s.mesh(sheet(1.05, 2.153, .16));
    this.face = s.mesh(sheet(1, 2.103, .135));
    this.key = s.mesh(box());
  }
  Phone.prototype.draw = function (m, screen) {
    var s = this.s, metal = hex('4b4582');
    s.draw(this.body, m, metal, 0, null, .75);
    s.draw(this.key, times(m, place(.55, .28, 0, 0, 0, 0, .02, .34, .05)), metal, 0, null, .75);
    s.draw(this.key, times(m, place(-.55, .42, 0, 0, 0, 0, .02, .2, .05)), metal, 0, null, .75);
    s.draw(this.key, times(m, place(-.55, .14, 0, 0, 0, 0, .02, .2, .05)), metal, 0, null, .75);
    s.draw(this.glass, times(m, place(0, 0, .0665, 0, 0, 0, 1)), hex('05060c'));
    s.draw(this.face, times(m, place(0, 0, .0685, 0, 0, 0, 1)), null, 2, s.picture('img/app/' + screen + '.webp'));
  };

  // The pointer leans every scene a little. Touch screens lean on their own.
  var aim = { x: 0, y: 0 };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', function (e) { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  }
  function show(list, on) {
    list.forEach(function (el, i) { el.classList.toggle('on', i === on); });
  }

  var scenes = {};

  // ---- Vastu: a house on the compass comes apart, layer by layer ----
  scenes.vastu = function (root, s) {
    var cube = s.mesh(box()), roof = s.mesh(cone(4, true)), spike = s.mesh(cone(24)), orb = s.mesh(ball()), plate = s.mesh(drum()), shade = s.mesh(sheet(1, 1, .5));
    var slides = Array.prototype.slice.call(root.querySelectorAll('[data-slide]')), was = -1;
    var WALL = hex('ffffff'), V = hex('5b3df5');
    // Walls and furniture: x, z, width, height, depth, colour
    var parts = [
      [0, -.86, 1.84, .42, .07, 0], [-.89, 0, .07, .42, 1.79, 0], [.89, 0, .07, .42, 1.79, 0], [-.56, .86, .72, .42, .07, 0], [.56, .86, .72, .42, .07, 0],
      [-.2, -.42, .06, .36, .86, 0], [.42, -.02, .92, .36, .06, 0], [-.62, .16, .5, .36, .06, 0], [.2, .56, .06, .36, .56, 0],
      [-.55, -.5, .42, .13, .5, 1], [-.55, -.68, .3, .19, .1, 2], [.4, -.5, .5, .15, .3, 3], [.74, -.68, .14, .3, .14, 4], [.55, .5, .36, .16, .36, 5], [-.4, .56, .5, .12, .2, 6], [-.62, .4, .14, .24, .14, 4]
    ].map(function (p) { p[5] = [WALL, hex('7b5cff'), hex('d9d2ff'), hex('ff6a5a'), hex('10a877'), hex('ffb020'), hex('3d84ff')][p[5]]; return p; });
    ['compass', 'plan'].forEach(function (n) { s.picture('img/3d/' + n + '.webp'); });
    return function (t, u, end) {
      var at = clamp(u / (end - .3) * 4, 0, 4), a1 = ramp(.45, 1, at), a2 = ramp(1.4, 2, at), a3 = ramp(2.4, 3, at), a4 = ramp(3.35, 3.95, at);
      // Looks down from higher up while the compass is the subject.
      s.begin(mix(.62, 1.12, a2 * (1 - a3)), 9);
      var small = s.wide < 4.4, k = small ? clamp(s.wide / 4.2, .5, .85) : 1;
      var now = clamp(Math.floor(at + .35), 0, 4);
      if (now !== was) { show(slides, now); was = now; }
      var enter = root.getBoundingClientRect().top / innerHeight, lift = a1 * .62 * (1 - a2);
      var turn = .5 + u * .55 + Math.sin(t * .3) * .08 + aim.x * .2 + clamp(enter, 0, 1) * -1.4;
      var all = place(small ? 0 : s.wide * .21, (small ? .95 : -.45) - a1 * (1 - a2) * .28 + a2 * (1 - a3) * .3, 0, 0, turn, 0, k * 1.08);
      function put(mesh, m, c, kind, pic, gloss) { s.draw(mesh, times(all, m), c, kind, pic, gloss); }
      s.gl.depthMask(false);
      s.draw(shade, times(all, place(0, -.42, 0, -PI / 2, 0, 0, 5.4)), hex('1a1550'), 3, null, 0, .4);
      s.gl.depthMask(true);
      // The compass swings round to find north, then rests.
      var swing = a2 * TAU + Math.sin(ramp(1.4, 2.4, at) * PI * 3) * .14;
      var disc = place(0, -.32, 0, 0, swing, 0, 1.78, .1, 1.78);
      put(plate, disc, V, 1, s.picture('img/3d/compass.webp'));
      var py = -.2 + lift * .2;
      put(cube, place(0, py, 0, 0, 0, 0, 2, .07, 2), WALL);
      s.draw(s.square || (s.square = s.mesh(sheet(2, 2, .02))), times(all, place(0, py + .073, 0, -PI / 2, 0, 0, .985)), null, 1, s.picture('img/3d/plan.webp'));
      // House
      var hy = -.12 + lift * 1.75, live = 1 - ramp(1.4, 1.8, at);
      if (live > .01) {
        put(cube, place(0, hy, 0, 0, 0, 0, 1.86, .03, 1.86), hex('eeeaff'));
        parts.forEach(function (p) { put(cube, place(p[0], hy + .03, p[1], 0, 0, 0, p[2], p[3] * live, p[4]), p[5]); });
        var ry = hy + .45 * live + ramp(.25, .9, at) * .3;
        put(cube, place(0, ry, 0, 0, 0, 0, 2.06 * live, .06 * live, 2.06 * live), V, 0, null, .1);
        put(roof, place(0, ry + .06, 0, 0, 0, 0, 2 * live, .84 * live, 2 * live), hex('6f52ff'), 0, null, .12);
        put(orb, place(0, ry + .86 * live, 0, 0, 0, 0, .13 * live), RING[0], 0, null, .3);
      }
      // Fourteen buildings rise, one for each kind of business place.
      if (a3 > 0 && a4 < 1) for (var i = 0; i < 14; i++) {
        var up = out((at - 2.55 - i * .035) / .5) * (1 - ramp(3.25 + i * .01, 3.55 + i * .01, at)), c = i % 5, row = i < 5 ? 0 : i < 9 ? 1 : 2;
        var bx = row === 1 ? (i - 5) * .44 - .66 : (row ? i - 9 : i) * .4 - .8, h = .35 + (i * 37 % 11) / 11 * .95;
        if (up < .01) continue;
        put(cube, place(bx, py + .08, row * .6 - .6, 0, 0, 0, .27, h * up, .3), [V, RING[1], RING[3], RING[0], hex('10a877')][c], 0, null, .08);
        put(cube, place(bx, py + .08 + h * up, row * .6 - .6, 0, 0, 0, .19, .05, .21), WALL);
        for (var f = 0; f < 3; f++) if (h * up > .2 + f * .26) put(cube, place(bx, py + .19 + f * .26, row * .6 - .6 + .148, 0, 0, 0, .17, .09, .012), hex('fff4d6'));
      }
      // Forty-six small objects circle above the plan.
      if (a4 > 0) for (var j = 0; j < 46; j++) {
        var ring = j < 10 ? 0 : j < 26 ? 1 : 2, of = [10, 16, 20][ring], n = j - [0, 10, 26][ring];
        var a = n / of * TAU + t * [.35, -.24, .16][ring], r = [.42, .92, 1.45][ring] * a4, z = .15 + [.95, .5, .1][ring] * a4 + Math.sin(t + j) * .03, w = .2 * out((at - 3.35 - j * .006) / .4);
        put([roof, orb, cube, spike][j % 4], place(Math.cos(a) * r, z, Math.sin(a) * r, 0, t * .6 + j, 0, w), [RING[0], RING[1], V, RING[3], hex('10a877')][j % 5], 0, null, .2);
      }
    };
  };

  // ---- Download page: the phone on its own, gently swaying ----
  scenes.solo = function (root, s) {
    var phone = new Phone(s);
    return function (t) {
      s.begin();
      var b = out(t / 1.6);
      phone.draw(place(0, Math.sin(t * .8) * .03 - .12, 0, .06 + aim.y * .06, -.34 + Math.sin(t * .5) * .1 + aim.x * .16, .03, 2.05 * mix(.9, 1, b)), 'home');
    };
  };

  // ---- Runs only the scenes that can be seen ----
  var live = [];
  function giveUp() { page.classList.remove('three'); live.length = 0; }
  function wake(it) {
    if (it.run || !page.classList.contains('three')) return;
    try {
      var canvas = it.root.querySelector('canvas');
      it.stage = new Stage(canvas); it.run = scenes[it.root.dataset.scene](it.root, it.stage);
      canvas.addEventListener('webglcontextlost', giveUp);
      live.push(it);
    } catch (x) { giveUp(); }
  }
  var all = Array.prototype.map.call(document.querySelectorAll('[data-scene]'), function (root) {
    var it = { root: root, seen: false, u: null };
    new IntersectionObserver(function (e) {
      it.seen = e[e.length - 1].isIntersecting;
      if (it.seen) wake(it);
    }, { rootMargin: '45% 0px' }).observe(root);
    return it;
  });
  // Scenes further down are prepared one at a time while the page is resting.
  var idle = window.requestIdleCallback || function (f) { setTimeout(f, 300); };
  var moved = 0;
  addEventListener('scroll', function () { moved = performance.now(); }, { passive: true });
  addEventListener('load', function () {
    setTimeout(function next() {
      if (performance.now() - moved < 350 && moved) { setTimeout(next, 200); return; }
      var it = all.filter(function (x) { return !x.run; })[0];
      if (it && page.classList.contains('three')) idle(function () { wake(it); setTimeout(next, 500); });
    }, 900);
  });
  var last = 0;
  function frame(now) {
    var step = Math.min(now - last, 100);
    last = now;
    live.forEach(function (it) {
      if (!it.seen) return;
      if (!it.began) it.began = now;
      // Screens scrolled since this scene reached the top (or came into view).
      var box = it.root.getBoundingClientRect(), pinned = it.root.classList.contains('long');
      var want = pinned ? clamp(-box.top / innerHeight, 0, box.height / innerHeight - 1) : clamp((innerHeight - box.top) / innerHeight, 0, 3);
      it.u = it.u === null ? want : it.u + (want - it.u) * (1 - Math.exp(-step / 85));
      it.run((now - it.began) / 1000, it.u, box.height / innerHeight - 1);
      it.stage.pace(step);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
