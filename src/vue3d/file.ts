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
    const { d } = this
    const i = this.n++ * 12
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = lacet
    d[i + 4] = t[0]
    d[i + 5] = t[1]
    d[i + 6] = t[2]
    d[i + 7] = k
    d[i + 8] = phase
    d[i + 9] = marche
    d[i + 10] = geste
    d[i + 11] = chute
  }
}
