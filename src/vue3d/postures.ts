import { POSTURES } from './animation'

/** un groupe d'exemplaires : douze nombres par homme, combien ils sont, et la ligne du premier */
export interface Poseur {
  hommes?: Float32Array
  nb: number
  rang: number
}
/** l'unité de texture que personne d'autre ne prend, dans aucun programme : voir unites.test.ts */
export const UNITE_POSTURES = 15

/** un modèle sans exemplaire : à l'origine, blanc, à sa taille, immobile ; ce que valent les attributs quand rien ne les porte */
const SEUL = [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]

/**
 * LA POSTURE DE CHACUN, UNE FOIS PAR IMAGE. Une ligne de texture par homme, écrite avant les ombres ; l'image, son
 * ombre et la passe nette la relisent (voir LIGNE, dans animation.ts). La ligne 0 est celle d'un modèle sans exemplaire.
 * Tous partent ensemble, en un envoi et deux dessins : groupe par groupe, il en fallait quatre-vingt-dix.
 */
export class Postures {
  private tex: WebGLTexture | null = null
  private fb: WebGLFramebuffer
  private vao: WebGLVertexArrayObject
  private tampon: WebGLBuffer
  private hommes = new Float32Array(12 * 256)
  private lignes = 0

  constructor(
    private readonly gl: WebGL2RenderingContext,
    /** la carte sait-elle écrire des nombres entiers sur 32 bits ? Sinon seize suffisent : un millimètre, un millième de tour */
    private readonly plein: boolean,
  ) {
    this.fb = gl.createFramebuffer()!
    this.tampon = gl.createBuffer()!
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon)
    for (let i = 5; i < 8; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, (i - 5) * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    this.hommes.set(SEUL)
    this.agrandir(256)
  }

  private agrandir(n: number): void {
    const { gl } = this
    gl.deleteTexture(this.tex)
    this.lignes = n
    this.tex = gl.createTexture()!
    this.lier()
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.plein ? gl.RGBA32F : gl.RGBA16F, POSTURES, n)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0)
  }

  /** la donne à lire à un programme, déjà branché */
  lier(u?: { uPostures?: WebGLUniformLocation; uRang?: WebGLUniformLocation }): void {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0 + UNITE_POSTURES)
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    if (u?.uPostures) gl.uniform1i(u.uPostures, UNITE_POSTURES)
    if (u?.uRang) gl.uniform1i(u.uRang, 0)
  }

  /** écrit la posture de tous, et dit à chaque groupe où sont ses hommes ; laisse la profondeur et le mélange éteints */
  ecrire(p: { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }, groupes: Iterable<Poseur>, t: number): void {
    const { gl } = this
    let n = 1
    for (const g of groupes) {
      if (!g.nb || !g.hommes) continue
      g.rang = n
      if ((n + g.nb) * 12 > this.hommes.length) {
        const v = new Float32Array((n + g.nb) * 24)
        v.set(this.hommes)
        this.hommes = v
      }
      this.hommes.set(g.hommes, n * 12)
      n += g.nb
    }
    if (n > this.lignes) this.agrandir(Math.max(n, this.lignes * 2))
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb)
    gl.viewport(0, 0, POSTURES, this.lignes)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    // rien à relire de l'image d'avant : une puce de téléphone n'a pas à la recharger
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(p.p)
    gl.uniform1f(p.u.uT, t)
    gl.uniform1f(p.u.uLignes, this.lignes)
    gl.uniform1i(p.u.uRang, 0)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tampon)
    gl.bufferData(gl.ARRAY_BUFFER, this.hommes, gl.DYNAMIC_DRAW, 0, n * 12)
    for (const m of [0, 1]) {
      gl.uniform1i(p.u.uMoitie, m)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    }
    gl.bindVertexArray(null)
  }

  detruire(): void {
    const { gl } = this
    gl.deleteTexture(this.tex)
    gl.deleteFramebuffer(this.fb)
    gl.deleteVertexArray(this.vao)
    gl.deleteBuffer(this.tampon)
  }
}
