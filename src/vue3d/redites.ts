/*
 * TAIRE LES REDITES. Dans un navigateur, chaque ordre donné à la carte traverse deux processus avant d'y
 * arriver : il est écrit, relu, vérifié, puis traduit. Un téléphone paie ce trajet à l'unité, que l'image ait
 * deux millions de points ou presque aucun. Sur trois mille ordres par image, plus de mille redisaient
 * à la carte ce qu'elle savait : la même couleur, la même matière, la même texture au même endroit.
 *
 * On retient donc ce qu'on lui a dit, et l'on ne passe que ce qui change. Cela se pose une fois sur le
 * contexte : le reste du moteur continue de tout demander, sans avoir à savoir qui a parlé avant lui.
 */

/** ce que l'on retient d'un uniforme : ses nombres, ou la dernière liste envoyée */
interface Su {
  a?: number
  b?: number
  c?: number
  d?: number
  l?: Float32Array
}
type Ou = (WebGLUniformLocation & Su) | null | undefined
type Liste = ArrayLike<number>

const POSE = Symbol('redites')
/** ce qui agit sur la texture branchée à l'unité en cours : l'unité doit être la bonne à ce moment-là, et à ce moment-là seulement */
export const AGIT = /^(tex(Image|SubImage|Storage|Parameter)|copyTex|compressedTex|generateMipmap|getTexParameter)/

/** vrai si cette liste est celle qu'on a envoyée la dernière fois ; sinon on la retient */
function redit(u: Su, l: Liste): boolean {
  const n = l.length
  let v = u.l
  if (v?.length === n) {
    let i = 0
    while (i < n && v[i] === Math.fround(l[i])) i++
    if (i === n) return true
  } else v = u.l = new Float32Array(n)
  for (let i = 0; i < n; i++) v[i] = l[i]
  return false
}

export function taire(gl: WebGL2RenderingContext): void {
  const g = gl as WebGL2RenderingContext & { [POSE]?: true }
  if (g[POSE]) return
  g[POSE] = true
  // les mêmes ordres, sans leurs types : une liste nous arrive en tableau ou en nombres serrés
  const libre = gl as unknown as Record<string, (...a: never[]) => unknown>

  const [f1, i1, f2, f3, f4] = [gl.uniform1f, gl.uniform1i, gl.uniform2f, gl.uniform3f, gl.uniform4f].map((f) => f.bind(gl)) as [typeof gl.uniform1f, typeof gl.uniform1i, typeof gl.uniform2f, typeof gl.uniform3f, typeof gl.uniform4f]
  gl.uniform1f = (u: Ou, a) => {
    if (!u || u.a === a) return
    u.a = a
    f1(u, a)
  }
  gl.uniform1i = (u: Ou, a) => {
    if (!u || u.a === a) return
    u.a = a
    i1(u, a)
  }
  gl.uniform2f = (u: Ou, a, b) => {
    if (!u || (u.a === a && u.b === b)) return
    u.a = a
    u.b = b
    f2(u, a, b)
  }
  gl.uniform3f = (u: Ou, a, b, c) => {
    if (!u || (u.a === a && u.b === b && u.c === c)) return
    u.a = a
    u.b = b
    u.c = c
    // une même place se remplit parfois par une liste : la liste d'avant ne vaut plus
    u.l = undefined
    f3(u, a, b, c)
  }
  gl.uniform4f = (u: Ou, a, b, c, d) => {
    if (!u || (u.a === a && u.b === b && u.c === c && u.d === d)) return
    u.a = a
    u.b = b
    u.c = c
    u.d = d
    u.l = undefined
    f4(u, a, b, c, d)
  }
  const [v3, v4] = [gl.uniform3fv, gl.uniform4fv].map((f) => f.bind(gl)) as [typeof gl.uniform3fv, typeof gl.uniform4fv]
  libre.uniform3fv = (u: Ou, l: Liste) => {
    if (!u || redit(u, l)) return
    u.a = undefined
    v3(u, l as Float32Array)
  }
  libre.uniform4fv = (u: Ou, l: Liste) => {
    if (!u || redit(u, l)) return
    u.a = undefined
    v4(u, l as Float32Array)
  }
  const m4 = gl.uniformMatrix4fv.bind(gl)
  libre.uniformMatrix4fv = (u: Ou, t: boolean, l: Liste) => {
    if (u && !redit(u, l)) m4(u, t, l as Float32Array)
  }

  // les textures : ce qui est branché à chaque unité, et l'unité que la carte croit en cours
  const [activer, brancher, jeter] = [gl.activeTexture.bind(gl), gl.bindTexture.bind(gl), gl.deleteTexture.bind(gl)]
  const branches = new Map<number, WebGLTexture | null>()
  let [voulue, vraie] = [gl.TEXTURE0 as number, -1]
  const accorder = () => {
    if (voulue !== vraie) activer((vraie = voulue))
  }
  gl.activeTexture = (u) => void (voulue = u)
  gl.bindTexture = (c, t) => {
    const k = voulue * 65536 + c
    if (branches.get(k) === t) return
    branches.set(k, t)
    accorder()
    brancher(c, t)
  }
  gl.deleteTexture = (t) => {
    // la carte la débranche d'elle-même, de partout
    if (t) for (const [k, q] of branches) if (q === t) branches.set(k, null)
    jeter(t)
  }
  for (const nom in gl) {
    if (!AGIT.test(nom) || typeof libre[nom] !== 'function') continue
    const agir = libre[nom].bind(gl)
    libre[nom] = (...a) => {
      accorder()
      return agir(...a)
    }
  }
}
