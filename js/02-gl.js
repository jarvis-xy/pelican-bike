'use strict';
/* WebGL2 的薄封装：程序、网格、渲染目标、每帧共享的统一数据块 */
let gl, GLX = {};
const PROGS = [];

function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return false;
  GLX.f32 = gl.getExtension('EXT_color_buffer_float');
  GLX.f16 = gl.getExtension('EXT_color_buffer_half_float');
  GLX.flin = gl.getExtension('OES_texture_float_linear');
  GLX.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  GLX.par = gl.getExtension('KHR_parallel_shader_compile');
  GLX.maxAniso = GLX.aniso ? gl.getParameter(GLX.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
  return !!(GLX.f32 || GLX.f16);
}

const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler2DShadow;
#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x,0.,1.)
#define LAMPC(c) pow(smoothstep(.70,1.,c),2.)
#define LAMPT vec3(1.,.72,.43)
layout(std140) uniform Frame{
  mat4 uVP;      // 当前通道的观察投影
  mat4 uIVP;     // 逆矩阵（主相机）
  mat4 uMVP;     // 镜像相机的观察投影，水面取倒影用
  mat4 uSVP;     // 阴影图
  mat4 uBodyM;   // 世界 → 躯干单位球，做大面积遮蔽
  vec4 uEye;     // xyz 相机，w=1 表示倒影通道
  vec4 uSun;     // 主光方向，w = 夜晚程度
  vec4 uSunC;    // 主光照度
  vec4 uSunS;    // 太阳方向（天空用），w = 太阳亮度
  vec4 uMoon;    // 月亮方向，w = 月亮亮度
  vec4 uT;       // 时间, dt, 速度, 风
  vec4 uScroll;  // 行进距离(取模), 0, 离地高度, 路面湿度
  vec4 uRes;     // 宽,高,1/宽,1/高
  vec4 uSim;     // 水波网格中心 x,z, 边长, 1/N
  vec4 uLamp;    // 车灯位置, w=亮度
  vec4 uLampD;   // 车灯方向
  vec4 uFogC;    // 月面亮度、灯光、一像素的张角、月亮半径
};
`;

function compile(type, src, name) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); s._src = src; s._name = name; return s;
}
function checkShader(s) {
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) || '', m = /ERROR: \d+:(\d+)/.exec(log), L = s._src.split('\n'), i = m ? +m[1] : 1;
    throw new Error('着色器 ' + s._name + ' 编译失败\n' + log + '\n' + L.slice(Math.max(0, i - 4), i + 3).map((x, k) => (Math.max(0, i - 4) + k + 1) + ': ' + x).join('\n'));
  }
}
class Prog {
  constructor(name, vs, fs, defs = '') {
    this.name = name; this.p = gl.createProgram();
    const D = defs.split(' ').filter(Boolean).map(d => '#define ' + d.replace('=', ' ') + '\n').join('');
    this.v = compile(gl.VERTEX_SHADER, GLSL_HEAD + D + vs, name + '.vs'); this.f = compile(gl.FRAGMENT_SHADER, GLSL_HEAD + D + fs, name + '.fs');
    gl.attachShader(this.p, this.v); gl.attachShader(this.p, this.f); gl.linkProgram(this.p); PROGS.push(this);
  }
  done() { return !GLX.par || gl.getProgramParameter(this.p, GLX.par.COMPLETION_STATUS_KHR); }
  finish() {
    checkShader(this.v); checkShader(this.f);
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error('链接失败 ' + this.name + '\n' + gl.getProgramInfoLog(this.p));
    this.u = {}; let unit = 0; gl.useProgram(this.p);
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i), loc = gl.getUniformLocation(this.p, a.name); if (!loc) continue;
      const k = a.name.replace('[0]', ''), U = this.u[k] = { loc, type: a.type, size: a.size };
      if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_CUBE || a.type === gl.SAMPLER_2D_SHADOW) { U.unit = unit++; gl.uniform1i(loc, U.unit); }
    }
    const b = gl.getUniformBlockIndex(this.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.p, b, 0);
    gl.deleteShader(this.v); gl.deleteShader(this.f); this.v = this.f = null;
  }
  use(o) { if (Prog.cur !== this) { gl.useProgram(this.p); Prog.cur = this; } if (o) this.set(o); return this; }
  set(o) {
    for (const k in o) {
      const U = this.u[k], v = o[k]; if (!U) continue;
      switch (U.type) {
        case gl.FLOAT: U.size > 1 ? gl.uniform1fv(U.loc, v) : gl.uniform1f(U.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(U.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(U.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(U.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(U.loc, false, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(U.loc, v); break;
        case gl.SAMPLER_2D: case gl.SAMPLER_2D_SHADOW: gl.activeTexture(gl.TEXTURE0 + U.unit); gl.bindTexture(gl.TEXTURE_2D, v.t || v); break;
        case gl.SAMPLER_CUBE: gl.activeTexture(gl.TEXTURE0 + U.unit); gl.bindTexture(gl.TEXTURE_CUBE_MAP, v.t || v); break;
      }
    }
    return this;
  }
}
Prog.cur = null;

/* 网格。attrs: {loc:[数组, 分量数, 每实例?, 类型?, 归一?]} */
class Mesh {
  constructor(attrs, index, count) {
    this.vao = gl.createVertexArray(); this.b = {}; gl.bindVertexArray(this.vao);
    for (const l in attrs) {
      const [d, n, inst, type, normd] = attrs[l], b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, d, inst === 2 || inst === 3 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); this.b[l] = b;
      const cols = Math.ceil(n / 4), sz = d.BYTES_PER_ELEMENT;
      for (let c = 0; c < cols; c++) {
        const L = +l + c; gl.enableVertexAttribArray(L);
        gl.vertexAttribPointer(L, cols > 1 ? 4 : n, type || gl.FLOAT, !!normd, cols > 1 ? n * sz : 0, c * 4 * sz);
        if (inst === 1 || inst === 2) gl.vertexAttribDivisor(L, 1);
      }
    }
    if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); this.n = index.length; this.it = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
    else this.n = count;
    gl.bindVertexArray(null);
  }
  update(l, d, n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.b[l]); n ? gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n) : gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); }
  draw(inst, mode) {
    gl.bindVertexArray(this.vao); const m = mode === undefined ? gl.TRIANGLES : mode;
    if (this.it) inst === undefined ? gl.drawElements(m, this.n, this.it, 0) : gl.drawElementsInstanced(m, this.n, this.it, 0, inst);
    else inst === undefined ? gl.drawArrays(m, 0, this.n) : gl.drawArraysInstanced(m, 0, this.n, inst);
  }
}

let triVAO;
function fullscreen() { if (!triVAO) triVAO = gl.createVertexArray(); gl.bindVertexArray(triVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }
const VS_FULL = `out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.-1.,0,1); }`;

/* 贴图与渲染目标 */
const FMT = () => ({
  rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
  rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE]
});
function texture(w, h, fmt, o = {}) {
  const [i, f, t] = FMT()[fmt], tx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx);
  const lv = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, lv, i, w, h);
  if (o.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, t, o.data);
  const mg = o.near ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mg); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : mg);
  const wr = o.wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.wrapS === 'repeat' ? gl.REPEAT : wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
  if (o.aniso && GLX.aniso) gl.texParameterf(gl.TEXTURE_2D, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, GLX.maxAniso));
  return { t: tx, w, h, f, ty: t, lv };
}
function target(w, h, fmt, o = {}) {
  const T = texture(w, h, fmt, o); T.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.t, 0);
  if (o.depth) { T.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.db); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.db); }
  return T;
}
function msTarget(w, h, samples) {
  const T = { w, h, samples }, i = gl.RGBA16F; T.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
  T.cb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.cb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, i, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.cb);
  T.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.db);
  return T;
}
function freeT(T) { if (!T) return; T.t && gl.deleteTexture(T.t); T.fb && gl.deleteFramebuffer(T.fb); T.cb && gl.deleteRenderbuffer(T.cb); T.db && gl.deleteRenderbuffer(T.db); }
function bindT(T, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.fb : null); gl.viewport(0, 0, w || T.w, h || T.h); }
function resolve(ms, dst, bits, filter) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb); gl.blitFramebuffer(0, 0, ms.w, ms.h, 0, 0, dst.w, dst.h, bits || gl.COLOR_BUFFER_BIT, filter || gl.NEAREST); }

/* 每帧统一数据块 */
const FRAME = { data: new Float32Array(16 * 5 + 4 * 12), buf: null };
function frameInit() { FRAME.buf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, FRAME.buf); gl.bufferData(gl.UNIFORM_BUFFER, FRAME.data.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, FRAME.buf); }
const F_OFF = { uVP: 0, uIVP: 16, uMVP: 32, uSVP: 48, uBodyM: 64, uEye: 80, uSun: 84, uSunC: 88, uSunS: 92, uMoon: 96, uT: 100, uScroll: 104, uRes: 108, uSim: 112, uLamp: 116, uLampD: 120, uFogC: 124 };
function frameSet(o) { for (const k in o) FRAME.data.set(o[k], F_OFF[k]); gl.bindBuffer(gl.UNIFORM_BUFFER, FRAME.buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, FRAME.data); }
