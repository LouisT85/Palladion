/** file d'exemplaires : 12 flottants chacun, voir `placer` dans les shaders */
export class File12 {
  d = new Float32Array(12 * 64)
  n = 0
  vider(): void {
    this.n = 0
  }
  mettre(x: number, y: number, z: number, lacet: number, t: readonly number[], k = 1, phase = 0, marche = 0, geste = 0, chute = 0): void {
    if ((this.n + 1) * 12 > this.d.length) {
      const d = new Float32Array(this.d.length * 2)
      d.set(this.d)
      this.d = d
    }
    this.d.set([x, y, z, lacet, t[0], t[1], t[2], k, phase, marche, geste, chute], this.n++ * 12)
  }
}
