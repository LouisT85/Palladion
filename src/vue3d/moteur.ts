import { alea } from '../components/map/art'
import { PAS, type Maillage } from './maillage'
import { add, borne, cross, inverse, mul, norm, ortho, perspective, produit, projeter, regarder, sub, type M4, type V3 } from './maths'
import * as S from './shaders'

/*
 * ═══════════════════════════ LE MOTEUR WEBGL2 ═══════════════════════════
 *
 * Une image se peint en six temps : la carte d'ombre vue du soleil, la scène en
 * HDR suréchantillonnée, l'eau et les fumées par-dessus, l'occlusion ambiante
 * tirée de la profondeur, le halo des lumières, puis le tirage final.
 *
 * Aucune dépendance : le jeu ne télécharge ni image ni son, il n'allait pas
 * embarquer six cents kilo-octets de moteur pour montrer un village.
 */

export interface Ambiance {
  /** vers l'astre qui éclaire (soleil ou lune) */
  astre: V3
  lumiere: V3
  zenith: V3
  horizon: V3
  ambHaut: V3
  ambBas: V3
  nuit: number
  couvert: number
  brume: number
  neige: number
  mouille: number
  sec: number
  herbeA: V3
  herbeB: V3
  expo: number
  /** 0 rien, 1 pluie, 2 neige */
  chute: 0 | 1 | 2
  vent: number
}

export interface Camera {
  oeil: V3
  cible: V3
  fov: number
}

interface Objet {
  vao: WebGLVertexArrayObject
  vbo: WebGLBuffer
  ibo: WebGLBuffer
  n: number
  montee: number
  coupe: number
  survol: number
}
interface Groupe {
  vao: WebGLVertexArrayObject
  vbo: WebGLBuffer
  ibo: WebGLBuffer
  inst: WebGLBuffer
  n: number
  nb: number
  ombre: boolean
}
export interface Feu {
  x: number
  y: number
  z: number
  r: number
}
export interface Particule {
  x: number
  y: number
  z: number
  taille: number
  r: number
  v: number
  b: number
  a: number
  graine: number
}

const OMBRE = 3072
const FEUX_MAX = 24

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }
interface Cible {
  fb: WebGLFramebuffer
  tex: WebGLTexture
  w: number
  h: number
}

export class Moteur {
  readonly gl: WebGL2RenderingContext
  private progs: Record<string, Prog> = {}
  private enCours: { nom: string; p: WebGLProgram; sh: WebGLShader[] }[] = []
  private objets = new Map<string, Objet>()
  private groupes = new Map<string, Groupe>()
  private eaux = new Map<string, { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; n: number }>()
  private vide: WebGLVertexArrayObject
  private partVao: WebGLVertexArrayObject
  private partBuf: WebGLBuffer
  private eclairVao: WebGLVertexArrayObject
  private eclairBuf: WebGLBuffer
  private ombreFb: WebGLFramebuffer
  private ombreTex: WebGLTexture
  private sol: WebGLTexture
  private hasard: WebGLTexture
  private ms: { fb: WebGLFramebuffer; c: WebGLRenderbuffer; d: WebGLRenderbuffer } | null = null
  private hdr: (Cible & { prof: WebGLTexture }) | null = null
  private ao: Cible[] = []
  private halo: Cible[] = []
  private W = 0
  private H = 0
  feux: Feu[] = []
  particules: Particule[] = []
  /** rubans d'éclair : segments [a, b, largeur, intensité] */
  eclairs: [V3, V3, number, number][] = []
  /** embrasement du ciel par la foudre, 0..1 */
  flash = 0
  vp: M4 = new Float32Array(16)
  inv: M4 = new Float32Array(16)

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 indisponible')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
      throw new Error('rendu HDR indisponible')
    this.gl = gl
    const P = (nom: string, vs: string, fs: string) => this.lancer(nom, vs, fs)
    P('scene', S.VS_SCENE, S.FS_SCENE)
    P('ombre', S.VS_OMBRE, S.FS_OMBRE)
    P('ciel', S.VS_PLEIN, S.FS_CIEL)
    P('eau', S.VS_EAU, S.FS_EAU)
    P('part', S.VS_PART, S.FS_PART)
    P('meteo', S.VS_METEO, S.FS_METEO)
    P('eclair', S.VS_ECLAIR, S.FS_ECLAIR)
    P('ssao', S.VS_PLEIN, S.FS_SSAO)
    P('flou', S.VS_PLEIN, S.FS_FLOU)
    P('seuil', S.VS_PLEIN, S.FS_SEUIL)
    P('flouG', S.VS_PLEIN, S.FS_FLOUG)
    P('final', S.VS_PLEIN, S.FS_FINAL)

    this.vide = gl.createVertexArray()!
    this.partVao = gl.createVertexArray()!
    this.partBuf = gl.createBuffer()!
    gl.bindVertexArray(this.partVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf)
    for (const [i, n, o] of [[0, 4, 0], [1, 4, 16], [2, 1, 32]] as const) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o)
      gl.vertexAttribDivisor(i, 1)
    }
    this.eclairVao = gl.createVertexArray()!
    this.eclairBuf = gl.createBuffer()!
    gl.bindVertexArray(this.eclairVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.eclairBuf)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0)
    gl.bindVertexArray(null)

    this.ombreTex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.ombreTex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, OMBRE, OMBRE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    this.ombreFb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ombreFb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.ombreTex, 0)
    gl.drawBuffers([gl.NONE])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    this.sol = gl.createTexture()!
    // la table de hasard où puisent tous les shaders : 256 × 256 octets tirés ici
    this.hasard = gl.createTexture()!
    const R = alea(9)
    gl.bindTexture(gl.TEXTURE_2D, this.hasard)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({ length: 65536 }, () => R() * 256))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    // valeurs constantes des attributs d'instance pour les objets uniques
    gl.vertexAttrib4f(5, 0, 0, 0, 0)
    gl.vertexAttrib4f(6, 1, 1, 1, 1)
    gl.vertexAttrib4f(7, 0, 0, 0, 0)
  }

  /** lance la compilation sans l'attendre : le pilote travaille sur ses propres fils */
  private lancer(nom: string, vs: string, fs: string): void {
    const gl = this.gl
    const p = gl.createProgram()!
    const sh = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([t, src]) => {
      const s = gl.createShader(t)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      gl.attachShader(p, s)
      return s
    })
    gl.linkProgram(p)
    this.enCours.push({ nom, p, sh })
  }

  /**
   * Vrai quand tous les programmes sont liés. Interroger un programme trop tôt
   * bloquerait la page jusqu'à la fin : on demande d'abord s'il est prêt.
   */
  pret(): boolean {
    const gl = this.gl
    if (!this.enCours.length) return true
    if (gl.isContextLost()) return false
    const par = gl.getExtension('KHR_parallel_shader_compile')
    if (par && this.enCours.some((e) => !gl.getProgramParameter(e.p, par.COMPLETION_STATUS_KHR))) return false
    for (const { nom, p, sh } of this.enCours) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(`programme ${nom} : ${sh.map((s) => gl.getShaderInfoLog(s) ?? '').join('')} ${gl.getProgramInfoLog(p)}`)
      sh.forEach((s) => gl.deleteShader(s))
      const u: Prog['u'] = {}
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(p, i)!
        u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name)!
      }
      if (u.uBruit) {
        gl.useProgram(p)
        gl.uniform1i(u.uBruit, 7)
      }
      this.progs[nom] = { p, u }
    }
    this.enCours = []
    return true
  }

  /** le plan du sol, dessiné au canvas 2D : chemins, dallages, usure, labours */
  poserSol(px: Uint8Array, cote: number): void {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.sol)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cote, cote, 0, gl.RGBA, gl.UNSIGNED_BYTE, px)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  private sommets(vbo: WebGLBuffer): void {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, PAS, 0)
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, PAS, 12)
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, PAS, 16)
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, PAS, 20)
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, false, PAS, 28)
  }

  private televerser(m: Maillage) {
    const gl = this.gl
    const vao = gl.createVertexArray()!
    const vbo = gl.createBuffer()!
    const ibo = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, m.tampon(), gl.STATIC_DRAW)
    this.sommets(vbo)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices(), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    return { vao, vbo, ibo, n: m.idx.length }
  }

  poser(cle: string, m: Maillage | null): Objet | null {
    const a = this.objets.get(cle)
    if (a) this.jeter(a)
    this.objets.delete(cle)
    if (!m || !m.idx.length) return null
    const o: Objet = { ...this.televerser(m), montee: 1, coupe: 1e4, survol: 0 }
    this.objets.set(cle, o)
    return o
  }
  objet(cle: string): Objet | undefined {
    return this.objets.get(cle)
  }

  /** un modèle répété : `inst` = 12 flottants par exemplaire (voir le shader) */
  grouper(cle: string, m: Maillage, ombre = true): void {
    const gl = this.gl
    const ancien = this.groupes.get(cle)
    if (ancien) {
      this.jeter(ancien)
      gl.deleteBuffer(ancien.inst)
    }
    const o = this.televerser(m)
    const inst = gl.createBuffer()!
    gl.bindVertexArray(o.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, inst)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(5 + i)
      gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16)
      gl.vertexAttribDivisor(5 + i, 1)
    }
    gl.bindVertexArray(null)
    this.groupes.set(cle, { ...o, inst, nb: 0, ombre })
  }
  repartir(cle: string, d: Float32Array, nb: number, fixe = false): void {
    const g = this.groupes.get(cle)
    if (!g) return
    g.nb = nb
    if (!nb) return
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, g.inst)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, d.subarray(0, nb * 12), fixe ? this.gl.STATIC_DRAW : this.gl.DYNAMIC_DRAW)
  }

  poserEau(cle: string, v: Float32Array | null, idx?: Uint32Array): void {
    const gl = this.gl
    const a = this.eaux.get(cle)
    if (a) this.jeter(a)
    this.eaux.delete(cle)
    if (!v || !idx) return
    const vao = gl.createVertexArray()!
    const vbo = gl.createBuffer()!
    const ibo = gl.createBuffer()!
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.eaux.set(cle, { vao, vbo, ibo, n: idx.length })
  }

  private jeter(o: { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer }): void {
    this.gl.deleteVertexArray(o.vao)
    this.gl.deleteBuffer(o.vbo)
    this.gl.deleteBuffer(o.ibo)
  }

  private cible(w: number, h: number, f = this.gl.RGBA16F): Cible {
    const gl = this.gl
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return { fb, tex, w, h }
  }

  private jeterCibles(): void {
    const gl = this.gl
    if (this.ms) {
      gl.deleteFramebuffer(this.ms.fb)
      gl.deleteRenderbuffer(this.ms.c)
      gl.deleteRenderbuffer(this.ms.d)
    }
    if (this.hdr) gl.deleteTexture(this.hdr.prof)
    for (const c of [this.hdr, ...this.ao, ...this.halo])
      if (c) {
        gl.deleteTexture(c.tex)
        gl.deleteFramebuffer(c.fb)
      }
    this.ms = null
    this.hdr = null
    this.ao = []
    this.halo = []
  }

  dimensionner(w: number, h: number): void {
    w = Math.max(2, Math.round(w))
    h = Math.max(2, Math.round(h))
    if (w === this.W && h === this.H) return
    this.W = w
    this.H = h
    this.canvas.width = w
    this.canvas.height = h
    const gl = this.gl
    this.jeterCibles()
    const n = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0)
    const c = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, c)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h)
    const d = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, d)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
    this.ms = { fb, c, d }
    const hdr = this.cible(w, h)
    const prof = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, prof)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, hdr.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, prof, 0)
    this.hdr = { ...hdr, prof }
    const m = (v: number, k: number) => Math.max(1, v >> k)
    this.ao = [this.cible(m(w, 1), m(h, 1)), this.cible(m(w, 1), m(h, 1))]
    this.halo = [2, 2, 4, 4].map((k) => this.cible(m(w, k), m(h, k)))
  }

  private lier(unite: number, tex: WebGLTexture, u?: WebGLUniformLocation): void {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0 + unite)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    if (u) gl.uniform1i(u, unite)
  }

  private communs(p: Prog, a: Ambiance, cam: Camera, t: number): void {
    const gl = this.gl
    const { u } = p
    const f3 = (n: string, v: V3) => u[n] && gl.uniform3f(u[n], v[0], v[1], v[2])
    const f1 = (n: string, v: number) => u[n] && gl.uniform1f(u[n], v)
    f3('uSoleil', a.astre)
    f3('uAstre', a.astre)
    f3('uSoleilCol', a.lumiere)
    f3('uZenith', a.zenith)
    f3('uHorizon', a.horizon)
    f3('uAmbHaut', a.ambHaut)
    f3('uAmbBas', a.ambBas)
    f3('uHerbeA', a.herbeA)
    f3('uHerbeB', a.herbeB)
    f3('uOeil', cam.oeil)
    f1('uNuit', a.nuit)
    f1('uCouvert', a.couvert)
    f1('uBrume', a.brume)
    f1('uNeige', a.neige)
    f1('uMouille', a.mouille)
    f1('uSec', a.sec)
    f1('uT', t)
    f1('uEclair', this.flash)
    if (u.uNbFeux) {
      const n = Math.min(FEUX_MAX, this.feux.length)
      const d = new Float32Array(FEUX_MAX * 4)
      for (let i = 0; i < n; i++) d.set([this.feux[i].x, this.feux[i].y, this.feux[i].z, this.feux[i].r], i * 4)
      gl.uniform1i(u.uNbFeux, n)
      gl.uniform4fv(u.uFeux, d)
    }
  }

  private dessiner(p: Prog, a: Ambiance, ombre: boolean): void {
    const gl = this.gl
    for (const [cle, o] of this.objets) {
      if (ombre && cle === 'terrain') continue
      gl.uniform4f(p.u.uMod, o.montee, o.coupe, a.vent, 0)
      if (p.u.uSurvol) gl.uniform1f(p.u.uSurvol, o.survol)
      gl.bindVertexArray(o.vao)
      gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0)
    }
    gl.uniform4f(p.u.uMod, 1, 1e4, a.vent, 0)
    if (p.u.uSurvol) gl.uniform1f(p.u.uSurvol, 0)
    for (const g of this.groupes.values()) {
      if (!g.nb || (ombre && !g.ombre)) continue
      gl.bindVertexArray(g.vao)
      gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, g.nb)
    }
  }

  private plein(p: Prog, c: Cible | null): void {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, c ? c.fb : null)
    gl.viewport(0, 0, c ? c.w : this.W, c ? c.h : this.H)
    gl.useProgram(p.p)
    gl.bindVertexArray(this.vide)
  }

  rendre(cam: Camera, a: Ambiance, t: number): void {
    const gl = this.gl
    if (gl.isContextLost() || !this.ms || !this.hdr) return
    const proj = perspective(cam.fov, this.W / this.H, 0.25, 1400)
    const vue = regarder(cam.oeil, cam.cible)
    this.vp = produit(proj, vue)
    this.inv = inverse(this.vp)

    this.lier(7, this.hasard)

    // ── 1. L'ombre : le cadre suit le regard, par pas entiers pour ne pas grouiller
    const dist = Math.hypot(...sub(cam.oeil, cam.cible))
    const R = borne(dist * 0.95, 22, 92)
    const vers = norm([cam.cible[0] - cam.oeil[0], 0, cam.cible[2] - cam.oeil[2]])
    let centre = dist < 6 ? add(cam.oeil, mul(vers, R * 0.75)) : ([...cam.cible] as V3)
    centre[1] = 0
    const lum = regarder(mul(a.astre, 160), [0, 0, 0])
    const c = projeter(lum, centre)
    const pas = (2 * R) / OMBRE
    const cx = Math.round(c[0] / pas) * pas
    const cy = Math.round(c[1] / pas) * pas
    const vpo = produit(ortho(cx - R, cx + R, cy - R, cy + R, 1, 340), lum)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ombreFb)
    gl.viewport(0, 0, OMBRE, OMBRE)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.6, 3)
    let p = this.progs.ombre
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, vpo)
    gl.uniform1f(p.u.uT, t)
    this.dessiner(p, a, true)
    gl.disable(gl.POLYGON_OFFSET_FILL)

    // ── 2. La scène
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fb)
    gl.viewport(0, 0, this.W, this.H)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    p = this.progs.scene
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
    gl.uniformMatrix4fv(p.u.uVPOmbre, false, vpo)
    this.lier(0, this.ombreTex, p.u.uOmbre)
    this.lier(1, this.sol, p.u.uSol)
    this.communs(p, a, cam, t)
    this.dessiner(p, a, false)

    // le ciel derrière tout, à la profondeur maximale
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(false)
    p = this.progs.ciel
    gl.useProgram(p.p)
    gl.bindVertexArray(this.vide)
    gl.uniformMatrix4fv(p.u.uInv, false, this.inv)
    this.communs(p, a, cam, t)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // ── 3. L'eau, puis ce qui flotte dans l'air
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    gl.depthMask(true)
    p = this.progs.eau
    gl.useProgram(p.p)
    gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
    gl.uniformMatrix4fv(p.u.uVPOmbre, false, vpo)
    this.lier(0, this.ombreTex, p.u.uOmbre)
    this.communs(p, a, cam, t)
    for (const e of this.eaux.values()) {
      gl.bindVertexArray(e.vao)
      gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_INT, 0)
    }
    gl.depthMask(false)
    const avant = norm(sub(cam.cible, cam.oeil))
    const droite = norm(cross(avant, [0, 1, 0]))
    const haut = cross(droite, avant)
    const lumi: V3 = add(mul(a.lumiere, 0.32), mul(a.ambHaut, 0.9))
    if (this.particules.length) {
      const d = this.particules
        .map((q) => ({ q, z: (q.x - cam.oeil[0]) * avant[0] + (q.y - cam.oeil[1]) * avant[1] + (q.z - cam.oeil[2]) * avant[2] }))
        .sort((x, y) => y.z - x.z)
      const v = new Float32Array(d.length * 9)
      d.forEach(({ q }, i) => v.set([q.x, q.y, q.z, q.taille, q.r, q.v, q.b, q.a, q.graine], i * 9))
      p = this.progs.part
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.uniform3f(p.u.uDroite, ...droite)
      gl.uniform3f(p.u.uHautCam, ...haut)
      gl.uniform3f(p.u.uLum, ...lumi)
      gl.bindVertexArray(this.partVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf)
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.length)
    }
    if (this.eclairs.length) {
      const v: number[] = []
      for (const [x, y, l, f] of this.eclairs) {
        const n = mul(norm(cross(sub(y, x), avant)), l)
        for (const [q, s] of [[x, 1], [x, -1], [y, 1], [y, 1], [x, -1], [y, -1]] as const)
          v.push(q[0] + n[0] * s, q[1] + n[1] * s, q[2] + n[2] * s, f)
      }
      p = this.progs.eclair
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.bindVertexArray(this.eclairVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.eclairBuf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, v.length / 4)
    }
    if (a.chute) {
      p = this.progs.meteo
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.u.uVP, false, this.vp)
      gl.uniform3f(p.u.uOeil, ...cam.oeil)
      gl.uniform3f(p.u.uDroite, ...droite)
      gl.uniform1f(p.u.uT, t % 1000)
      gl.uniform1f(p.u.uType, a.chute - 1)
      gl.uniform3f(p.u.uLum, ...lumi)
      gl.bindVertexArray(this.vide)
      gl.drawArrays(gl.TRIANGLES, 0, (a.chute === 1 ? 16000 : 9000) * 6)
    }
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(true)

    // ── 4. On résout le suréchantillonnage, couleur puis profondeur
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.fb)
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.DEPTH_BUFFER_BIT, gl.NEAREST)

    // ── 5. Occlusion ambiante et halo
    const trois = () => gl.drawArrays(gl.TRIANGLES, 0, 3)
    p = this.progs.ssao
    this.plein(p, this.ao[0])
    this.lier(0, this.hdr.prof, p.u.uProf)
    gl.uniformMatrix4fv(p.u.uInvP, false, inverse(proj))
    gl.uniformMatrix4fv(p.u.uP, false, proj)
    trois()
    p = this.progs.flou
    for (const [de, vers2, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1]] as const) {
      this.plein(p, this.ao[vers2])
      this.lier(0, this.ao[de].tex, p.u.uA)
      gl.uniform2f(p.u.uDir, dx / this.ao[0].w, dy / this.ao[0].h)
      trois()
    }
    const flouter = (i: number, j: number, k: number) => {
      const q = this.progs.flouG
      for (let n = 0; n < k; n++)
        for (const [de, a2, dx, dy] of [[i, j, 1, 0], [j, i, 0, 1]] as const) {
          this.plein(q, this.halo[a2])
          this.lier(0, this.halo[de].tex, q.u.uA)
          gl.uniform2f(q.u.uDir, dx / this.halo[i].w, dy / this.halo[i].h)
          trois()
        }
    }
    p = this.progs.seuil
    this.plein(p, this.halo[0])
    this.lier(0, this.hdr.tex, p.u.uA)
    gl.uniform1f(p.u.uSeuil, 1.15)
    trois()
    flouter(0, 1, 2)
    this.plein(p, this.halo[2])
    this.lier(0, this.halo[0].tex, p.u.uA)
    gl.uniform1f(p.u.uSeuil, 0)
    trois()
    flouter(2, 3, 3)

    // ── 6. Le tirage
    p = this.progs.final
    this.plein(p, null)
    this.lier(0, this.hdr.tex, p.u.uA)
    this.lier(1, this.ao[0].tex, p.u.uAO)
    this.lier(2, this.halo[0].tex, p.u.uB1)
    this.lier(3, this.halo[2].tex, p.u.uB2)
    this.lier(4, this.hdr.prof, p.u.uProf)
    const as = projeter(this.vp, add(cam.oeil, mul(a.astre, 500)))
    const vu = as[3] > 0 ? borne(1.5 - Math.max(Math.abs(as[0]), Math.abs(as[1])), 0, 1) : 0
    gl.uniform2f(p.u.uAstreEcran, as[0] * 0.5 + 0.5, as[1] * 0.5 + 0.5)
    gl.uniform1f(p.u.uRayons, vu * 0.16 * (1 - a.couvert) * (1 - a.nuit * 0.8))
    gl.uniform3f(p.u.uTeinte, ...a.lumiere)
    gl.uniform1f(p.u.uExpo, a.expo)
    gl.uniform1f(p.u.uNuit, a.nuit)
    gl.uniform1f(p.u.uT, t)
    trois()
    gl.bindVertexArray(null)
  }

  detruire(): void {
    this.jeterCibles()
    for (const o of this.objets.values()) this.jeter(o)
    for (const g of this.groupes.values()) this.jeter(g)
    for (const e of this.eaux.values()) this.jeter(e)
    for (const p of [...Object.values(this.progs), ...this.enCours]) this.gl.deleteProgram(p.p)
    for (const g of this.groupes.values()) this.gl.deleteBuffer(g.inst)
    this.gl.deleteFramebuffer(this.ombreFb)
    this.gl.deleteTexture(this.ombreTex)
    this.gl.deleteTexture(this.sol)
    this.gl.deleteTexture(this.hasard)
    // on ne force PAS la perte du contexte : React rejoue ses effets en
    // développement, et le même canvas doit pouvoir resservir
  }
}
