(() => {
  'use strict';

  const M4 = {
    create() {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    multiply(out, a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
      }
      out.set(o);
      return out;
    },
    perspective(out, fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) / (near - far);
      out[11] = -1;
      out[14] = (2 * far * near) / (near - far);
      return out;
    },
    lookAt(out, eye, center, up) {
      let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
      let l = Math.hypot(zx, zy, zz) || 1;
      zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1;
      xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
      out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
      out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
      out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      out[15] = 1;
      return out;
    },
    compose(out, px, py, pz, yaw, pitch, roll, sx, sy, sz) {
      const cy = Math.cos(yaw), sy2 = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const r00 = cy * cr + sy2 * sp * sr;
      const r01 = -cy * sr + sy2 * sp * cr;
      const r02 = sy2 * cp;
      const r10 = cp * sr;
      const r11 = cp * cr;
      const r12 = -sp;
      const r20 = -sy2 * cr + cy * sp * sr;
      const r21 = sy2 * sr + cy * sp * cr;
      const r22 = cy * cp;
      out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
      out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
      out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
      out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
      return out;
    },
  };

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('shader: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('link: ' + log);
    }
    const uni = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      uni[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name);
    }
    return { prog: p, uni };
  }

  function createMesh(gl, verts, indices, opts = {}) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    let ibo = null;
    let count = verts.length / 6;
    if (indices && indices.length) {
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      count = indices.length;
    }
    let instVbo = null;
    let instCount = 0;
    if (opts.instances) {
      instVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
      gl.bufferData(gl.ARRAY_BUFFER, opts.instances, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0);
      gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16);
      gl.vertexAttribDivisor(3, 1);
      instCount = opts.instances.length / 8;
    }
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, instVbo, count, instCount, indexed: !!ibo };
  }

  function updateInstances(gl, mesh, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    mesh.instCount = data.length / 8;
  }

  const Gen = {
    push(v, x, y, z, c) {
      v.push(x, y, z, c[0], c[1], c[2]);
    },
    box(w, h, d, col, colTop) {
      const v = [], idx = [];
      const x = w / 2, y = h / 2, z = d / 2;
      const top = colTop || col.map((c) => Math.min(1, c * 1.25));
      const bot = col.map((c) => c * 0.55);
      const sides = [
        [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], col],
        [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], col],
        [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], col],
        [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], col],
        [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], top],
        [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], bot],
      ];
      for (const f of sides) {
        const b = v.length / 6;
        const c = f[4];
        for (let i = 0; i < 4; i++) this.push(v, f[i][0], f[i][1], f[i][2], c);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    cylinder(r0, r1, h, segs, col0, col1) {
      const v = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        this.push(v, c * r0, 0, s * r0, col0);
        this.push(v, c * r1, h, s * r1, col1);
      }
      for (let i = 0; i < segs; i++) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    cone(r, h, segs, col0, col1) {
      const v = [], idx = [];
      this.push(v, 0, 0, 0, col0);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.push(v, Math.cos(a) * r, 0, Math.sin(a) * r, col0);
      }
      for (let i = 0; i < segs; i++) idx.push(0, i + 2, i + 1);
      const b = v.length / 6;
      this.push(v, 0, h, 0, col1);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.push(v, Math.cos(a) * r, 0, Math.sin(a) * r, col0);
      }
      for (let i = 0; i < segs; i++) idx.push(b, b + 1 + i, b + 2 + i);
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    octa(sx, sy, sz, col0, col1) {
      const v = [], idx = [];
      const top = [0, sy, 0], bot = [0, -sy, 0];
      const ring = [[sx, 0, 0], [0, 0, sz], [-sx, 0, 0], [0, 0, -sz]];
      this.push(v, top[0], top[1], top[2], col1);
      for (const p of ring) this.push(v, p[0], p[1], p[2], col0);
      this.push(v, bot[0], bot[1], bot[2], col0.map((c) => c * 0.6));
      for (let i = 0; i < 4; i++) {
        const a = 1 + i, b = 1 + ((i + 1) % 4);
        idx.push(0, a, b, 5, b, a);
      }
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    rock(radius, hash) {
      const t = (1 + Math.sqrt(5)) / 2;
      let verts = [
        [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
        [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
        [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
      ];
      let faces = [
        [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
        [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
        [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
      ];
      const midCache = new Map();
      function midpoint(a, b) {
        const key = a < b ? a + '_' + b : b + '_' + a;
        if (midCache.has(key)) return midCache.get(key);
        const m = [
          (verts[a][0] + verts[b][0]) / 2,
          (verts[a][1] + verts[b][1]) / 2,
          (verts[a][2] + verts[b][2]) / 2,
        ];
        verts.push(m);
        const i = verts.length - 1;
        midCache.set(key, i);
        return i;
      }
      const faces2 = [];
      for (const [a, b, c] of faces) {
        const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        faces2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = faces2;
      const col = [0.62, 0.60, 0.66];
      const v = [], idx = [];
      for (const p of verts) {
        let l = Math.hypot(p[0], p[1], p[2]) || 1;
        const d = 0.72 + 0.5 * hash(p[0], p[1], p[2]);
        this.push(v, (p[0] / l) * radius * d, (p[1] / l) * radius * d, (p[2] / l) * radius * d,
          [col[0] * (0.8 + 0.3 * d), col[1], col[2] * (0.9 + 0.2 * d)]);
      }
      for (const f of faces) idx.push(f[0], f[1], f[2]);
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    disc(segs, col) {
      const v = [], idx = [];
      this.push(v, 0, 0, 0, col);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.push(v, Math.cos(a), 0, Math.sin(a), col);
      }
      for (let i = 0; i < segs; i++) idx.push(0, i + 2, i + 1);
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
    quad(col) {
      const v = [], idx = [];
      this.push(v, -0.5, 0, 0, col);
      this.push(v, 0.5, 0, 0, col);
      this.push(v, 0.5, 1, 0, col);
      this.push(v, -0.5, 1, 0, col);
      idx.push(0, 1, 2, 0, 2, 3);
      return { verts: new Float32Array(v), indices: new Uint16Array(idx) };
    },
  };

  const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_color;
layout(location=2) in vec4 a_iPosScale;
layout(location=3) in vec4 a_iRotTint;
uniform mat4 u_viewProj;
uniform mat4 u_model;
out vec3 v_pos;
out vec3 v_color;
void main() {
  vec3 p = a_pos * a_iPosScale.w;
  float c = a_iRotTint.x, s = a_iRotTint.y;
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vec4 w = u_model * vec4(p, 1.0);
  w.xyz += a_iPosScale.xyz;
  v_pos = w.xyz;
  v_color = a_color * a_iRotTint.z;
  gl_Position = u_viewProj * w;
}`;

  const MAIN_FS = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_color;
uniform vec3 u_sunDir;
uniform vec3 u_sunColor;
uniform vec3 u_ambient;
uniform vec3 u_camPos;
uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform float u_alpha;
uniform float u_emissive;
uniform vec3 u_emissColor;
out vec4 frag;
void main() {
  vec3 n = normalize(cross(dFdx(v_pos), dFdy(v_pos)));
  if (n.y < 0.0) n = -n;
  float diff = max(dot(n, u_sunDir), 0.0);
  vec3 col = v_color * (u_ambient + u_sunColor * diff);
  col += u_emissive * u_emissColor;
  float d = distance(v_pos, u_camPos);
  float f = 1.0 - exp(-d * d * u_fogDensity * u_fogDensity);
  col = mix(col, u_fogColor, clamp(f, 0.0, 1.0));
  frag = vec4(col, u_alpha);
}`;

  const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
uniform mat4 u_viewProj;
uniform float u_time;
out vec3 v_pos;
out vec3 v_normal;
void main() {
  vec3 p = a_pos;
  float w1 = sin(p.x * 0.10 + u_time * 1.05) * 0.26;
  float w2 = sin(p.z * 0.13 - u_time * 0.85) * 0.22;
  float w3 = sin((p.x + p.z) * 0.055 + u_time * 0.55) * 0.30;
  p.y = w1 + w2 + w3;
  float dx = 0.10 * cos(p.x * 0.10 + u_time * 1.05) * 0.26
           + 0.055 * cos((p.x + p.z) * 0.055 + u_time * 0.55) * 0.30;
  float dz = 0.13 * cos(p.z * 0.13 - u_time * 0.85) * 0.22
           + 0.055 * cos((p.x + p.z) * 0.055 + u_time * 0.55) * 0.30;
  v_normal = normalize(vec3(-dx, 1.0, -dz));
  v_pos = p;
  gl_Position = u_viewProj * vec4(p, 1.0);
}`;

  const WATER_FS = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_normal;
uniform vec3 u_sunDir;
uniform vec3 u_sunColor;
uniform vec3 u_ambient;
uniform vec3 u_camPos;
uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform vec3 u_deep;
uniform vec3 u_shallow;
out vec4 frag;
void main() {
  vec3 n = normalize(v_normal);
  vec3 v = normalize(u_camPos - v_pos);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  vec3 base = mix(u_deep, u_shallow, clamp(fres * 1.4, 0.0, 1.0));
  vec3 col = base * (u_ambient + u_sunColor * max(dot(n, u_sunDir), 0.0) * 0.9);
  vec3 hv = normalize(u_sunDir + v);
  col += u_sunColor * pow(max(dot(n, hv), 0.0), 110.0) * 1.1;
  float d = distance(v_pos, u_camPos);
  float f = 1.0 - exp(-d * d * u_fogDensity * u_fogDensity);
  col = mix(col, u_fogColor, clamp(f, 0.0, 1.0));
  frag = vec4(col, 0.82);
}`;

  const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.9999, 1.0);
}`;

  const SKY_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec3 u_fwd;
uniform vec3 u_right;
uniform vec3 u_up;
uniform vec2 u_tan;
uniform vec3 u_sunDir;
uniform vec3 u_zenith;
uniform vec3 u_horizon;
uniform vec3 u_sunTint;
uniform vec3 u_cloudCol;
uniform float u_night;
uniform float u_time;
out vec4 frag;
float hash21(vec2 p) {
  p = fract(p * vec2(233.34, 851.73));
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}
float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return a + (b - a) * f.x + (c - a) * f.y + (a - b - c + d) * f.x * f.y;
}
float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += vnoise2(p) * amp;
    p = p * 2.03 + vec2(17.3, 9.1);
    amp *= 0.5;
  }
  return v;
}
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
void main() {
  vec2 c = v_uv * 2.0 - 1.0;
  vec3 dir = normalize(u_fwd + u_right * c.x * u_tan.x + u_up * c.y * u_tan.y);
  float t = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(u_horizon, u_zenith, pow(t, 0.55));
  if (dir.y < 0.0) col = mix(u_horizon, u_horizon * 0.45, clamp(-dir.y * 3.0, 0.0, 1.0));
  float sd = dot(dir, u_sunDir);
  col += u_sunTint * pow(max(sd, 0.0), 220.0) * 0.9;
  col += u_sunTint * smoothstep(0.9993, 0.99965, sd) * 1.6;
  vec3 md = -u_sunDir;
  float msd = dot(dir, md);
  col += vec3(0.75, 0.82, 1.0) * smoothstep(0.9994, 0.9997, msd) * u_night * 1.2;
  if (u_night > 0.01) {
    vec3 sp = dir * 240.0;
    vec3 cell = floor(sp);
    vec3 fp = fract(sp) - 0.5;
    float h = hash13(cell);
    float star = step(0.9965, h) * smoothstep(0.28, 0.02, length(fp));
    float tw = 0.55 + 0.45 * sin(u_time * 2.4 + h * 90.0);
    col += vec3(0.9, 0.95, 1.0) * star * tw * u_night * smoothstep(0.0, 0.15, dir.y);
  }
  if (dir.y > 0.015) {
    vec2 cp = dir.xz / (dir.y + 0.14);
    vec2 q = cp * 0.028 + vec2(u_time * 0.006, u_time * 0.0025);
    float cl = fbm2(q);
    float cov = smoothstep(0.52, 0.8, cl) * smoothstep(0.015, 0.12, dir.y);
    col = mix(col, u_cloudCol, cov * 0.85);
  }
  frag = vec4(col, 1.0);
}`;

  const PART_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec4 a_data;
uniform mat4 u_viewProj;
uniform float u_pointScale;
out vec3 v_color;
void main() {
  vec4 clip = u_viewProj * vec4(a_pos, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(a_data.w * u_pointScale / max(clip.w, 0.1), 1.0, 90.0);
  v_color = a_data.rgb;
}`;

  const PART_FS = `#version 300 es
precision highp float;
in vec3 v_color;
out vec4 frag;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float a = max(0.0, 1.0 - dot(d, d));
  frag = vec4(v_color * a, a);
}`;

  window.Retro = window.Retro || {};
  window.Retro.WorldGL = { M4, createProgram, createMesh, updateInstances, Gen, MAIN_VS, MAIN_FS, WATER_VS, WATER_FS, SKY_VS, SKY_FS, PART_VS, PART_FS };
})();
