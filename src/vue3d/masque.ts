import type { Maillage } from './maillage'
import type { Boite } from './morceaux'
import { CASE, COTE, DEMI, panDe, type Plein } from './pleins'
import type { ASonder, Sonde } from './sonde'
import { R_MUR } from './terrain'

/*
 * ═══════════════════════════ DERRIÈRE LES MURS ═══════════════════════════
 *
 * À pied, une maison et un rempart cachent une bonne part de la ville, et la
 * carte en transformait pourtant chaque sommet. On regarde donc autour de l'œil,
 * à plat : de fuseau en fuseau, jusqu'à quelle hauteur la vue est bouchée, et à
 * partir de quelle distance. Une boîte dont le sommet reste sous cette ligne,
 * dans tous les fuseaux qu'elle touche, ne se voit d'aucun pixel.
 *
 * Tout penche du même côté : les pleins sont rognés (voir pleins.ts), les fuseaux
 * plus étroits qu'une case, les boîtes un peu élargies. Et la ligne ne dépend que
 * de la place de l'œil : qu'il tourne vite ou non, elle est juste dès cette image.
 *
 * Pourquoi pas les questions d'occlusion de WebGL2 ? Leur réponse arrive deux ou
 * trois images plus tard : en tournant la tête, ce qui se découvre manquerait.
 */

/** les fuseaux du tour ; on les juge d'abord par bottes de huit */
const TOUR = 800
const ANGLE = (2 * Math.PI) / TOUR
const BOTTES = TOUR >> 3
/** jusqu'où l'on cherche des murs, et à quelle distance un fuseau devient plus large qu'une demi-case */
const PORTEE = 64
const MI = 31
/** les pas du regard : un quart de mètre jusqu'à quatre, puis un demi. En sauter ne ferait que cacher moins ; mais un rempart est mince */
const K = 16 + 120
/** ce que le vent, un modèle de loin ou un bras qui se tend ajoutent à une boîte */
const LARGE = 0.4
const HAUT = 0.2
/** plus haut, on voit par-dessus les toits : chercher ce qu'ils cachent coûterait plus que cela n'épargne */
const PLAFOND = 26
/** un mur s'efface devant le chef dans un rayon ; celui qui le touche à tant de mètres près ne cache plus rien */
const FONDU = 1
/** un mur aussi près de l'œil : peut-être est-on dedans */
const FROLE = 0.75
const NOEUDS = COTE + 1
/** la carte vue de haut, par carrés de huit cases : là où rien ne dépasse, le regard avance de quatre pas */
const GROS = COTE / 8
const LONGUES = 16
const RIEN = -1e9

/** ce que l'on doit savoir d'un édifice pour se fier à ses murs */
export interface Bati {
  montee: number
  coupe: number
  chute: number
  leves?: number
  mort?: boolean
  plein?: Plein
}
type Batis = ReadonlyMap<string, Bati>

const plus = (f: (a: number) => number, i: number, n: number): number => {
  // le plus grand sur l'arc : à l'un de ses bouts, ou à un quart de tour qui tombe dedans
  let m = 0
  for (let k = 0; k <= n; k++) m = Math.max(m, Math.abs(f((i + k) * ANGLE)))
  return m
}
/** le milieu de chaque fuseau ; et ce qu'il faut pour savoir au plus tôt où un fuseau, ou une botte, entre dans une boîte */
const COS = Float64Array.from({ length: TOUR }, (_, i) => Math.cos((i + 0.5) * ANGLE))
const SIN = Float64Array.from({ length: TOUR }, (_, i) => Math.sin((i + 0.5) * ANGLE))
const ICOS = Float64Array.from({ length: TOUR }, (_, i) => 1 / plus(Math.cos, i, 1))
const ISIN = Float64Array.from({ length: TOUR }, (_, i) => 1 / plus(Math.sin, i, 1))
const GCOS = Float64Array.from({ length: BOTTES }, (_, g) => 1 / plus(Math.cos, g * 8, 8))
const GSIN = Float64Array.from({ length: BOTTES }, (_, g) => 1 / plus(Math.sin, g * 8, 8))
/** la distance de chaque pas, et son inverse */
const LOIN = Float64Array.from({ length: K }, (_, k) => (k < LONGUES ? (k + 1) / 4 : 4 + (k - 15) / 2))
const INV = LOIN.map((d) => 1 / d)
/** le dernier pas fait à cette distance ; -1, aucun */
const rang = (d: number): number => (d < 4 ? Math.floor(d * 4) - 1 : d < PORTEE ? 15 + Math.floor((d - 4) * 2) : K - 1)

const debout = (o: Bati | undefined): o is Bati => !!o && !o.mort && o.montee === 1 && o.coupe > 9e3 && !o.chute && o.leves === undefined
/** ce bout-ci est-il fermé par celui d'en face ? À deux cubes près, le jeu de l'un à l'autre : pour voir au travers, il faudrait deux trous */
const ferme = (a: Uint8Array, b: Uint8Array): boolean => {
  for (let k = 0; k < a.length; k++) if (a[k] > Math.max(b[k - 2] ?? 0, b[k - 1] ?? 0, b[k] ?? 0, b[k + 1] ?? 0, b[k + 2] ?? 0) + 2) return false
  return true
}

export class Masque {
  /** faux : on dessine tout, caché ou non */
  ouvert = true
  /** y a-t-il des murs où se cacher, cette image-ci ? */
  actif = false
  /** jusqu'où monte le plein de chaque case, en quarts de mètre ; puis le plus bas des quatre cases autour de chaque nœud. Zéro : rien */
  private haut = new Uint8Array(COTE * COTE)
  private noeud = new Uint8Array(NOEUDS * NOEUDS)
  /** le même, sur seize cases : au loin, un fuseau est plus large */
  private ample = new Uint8Array(NOEUDS * NOEUDS)
  /** le plus haut de chaque carré, et d'un mètre et demi autour */
  private cap = new Uint8Array(GROS * GROS)
  private poses: { o: Bati; p: Plein }[] = []
  private cime = 0
  /** par fuseau, puis par botte, la pente sous laquelle rien ne passe, de pas en pas ; et l'image pour laquelle on l'a cherchée */
  private ligne = new Float32Array(TOUR * K)
  private gerbe = new Float32Array(BOTTES * K)
  private quand = new Int32Array(BOTTES)
  private image = 0
  private neuf = false
  private x = 0
  private y = 0
  private z = 0
  /** les fuseaux que montre l'image : le premier, et combien */
  private de = 0
  private nb = TOUR
  /** le sujet : sa direction, sa distance, le rayon à dégager */
  private ax = 0
  private az = 0
  private al = 0
  private ar = 0

  /** cet édifice est entier ; un pan de rempart, creux et ouvert aux deux bouts, l'est si ses voisins le ferment */
  private tient(o: Bati, batis: Batis): boolean {
    const p = o.plein
    if (!p || !debout(o)) return false
    if (!p.voisins || !p.bouts) return true
    for (let k = 0; k < 2; k++) {
      const v = batis.get(p.voisins[k])
      if (!debout(v) || !v.plein?.bouts || !ferme(p.bouts[k], v.plein.bouts[1 - k])) return false
    }
    return true
  }
  /** ce qui se bâtit, tombe ou s'ouvre ne cache plus rien dès cette image */
  private accorder(liste: readonly (readonly [string, Bati])[], batis: Batis): void {
    const { poses } = this
    for (let i = poses.length - 1; i >= 0; i--) {
      const { o, p } = poses[i]
      if (o.plein === p && this.tient(o, batis)) continue
      poses[i] = poses[poses.length - 1]
      poses.pop()
      this.refaire(p)
    }
    for (let i = 0; i < liste.length; i++) {
      const o = liste[i][1]
      if (!o.plein) continue
      let la = false
      for (let k = 0; k < poses.length && !la; k++) la = poses[k].o === o
      if (la || !this.tient(o, batis)) continue
      poses.push({ o, p: o.plein })
      this.refaire(o.plein)
    }
  }
  private refaire({ i, j, w, h }: Plein): void {
    const { haut, noeud, ample, cap, poses } = this
    this.neuf = true
    for (let v = j; v < j + h; v++) haut.fill(0, v * COTE + i, v * COTE + i + w)
    this.cime = 0
    for (let k = 0; k < poses.length; k++) {
      const { p } = poses[k]
      this.cime = Math.max(this.cime, p.cime)
      const u0 = Math.max(i, p.i)
      const u1 = Math.min(i + w, p.i + p.w)
      for (let v = Math.max(j, p.j); v < Math.min(j + h, p.j + p.h); v++)
        for (let u = u0; u < u1; u++) {
          const y = p.haut[(v - p.j) * p.w + u - p.i]
          if (y > haut[v * COTE + u]) haut[v * COTE + u] = y
        }
    }
    for (let v = Math.max(1, j); v <= Math.min(COTE - 1, j + h); v++)
      for (let u = Math.max(1, i); u <= Math.min(COTE - 1, i + w); u++) {
        const q = v * COTE + u
        noeud[v * NOEUDS + u] = Math.min(haut[q], haut[q - 1], haut[q - COTE], haut[q - COTE - 1])
      }
    for (let v = Math.max(1, j - 1); v <= Math.min(COTE - 1, j + h + 1); v++)
      for (let u = Math.max(1, i - 1); u <= Math.min(COTE - 1, i + w + 1); u++) {
        const q = v * NOEUDS + u
        ample[q] = Math.min(noeud[q - NOEUDS - 1], noeud[q - NOEUDS + 1], noeud[q + NOEUDS - 1], noeud[q + NOEUDS + 1])
      }
    for (let v = Math.max(0, j - 7) >> 3; v <= Math.min(COTE - 1, j + h + 7) >> 3; v++)
      for (let u = Math.max(0, i - 7) >> 3; u <= Math.min(COTE - 1, i + w + 7) >> 3; u++) {
        let y = 0
        for (let b = Math.max(0, v * 8 - 7); b < Math.min(COTE, v * 8 + 15); b++) for (let a = Math.max(0, u * 8 - 7); a < Math.min(COTE, u * 8 + 15); a++) if (haut[b * COTE + a] > y) y = haut[b * COTE + a]
        cap[v * GROS + u] = y
      }
  }

  /**
   * Se place à l'œil, avant de peindre une image. `sujet` : ce que l'on suit des yeux et le rayon où les murs
   * s'effacent devant lui (voir uSujet) ; `liste` : ce que l'image montre de bâti ; `batis` : tout, par son nom.
   */
  lever(oeil: readonly number[], cible: readonly number[], fov: number, ratio: number, sujet: readonly number[], liste: readonly (readonly [string, Bati])[] | undefined, batis: Batis): void {
    this.actif = false
    if (!this.ouvert || !liste) return
    this.accorder(liste, batis)
    // sous terre, dans la citerne, le regard passe par-dessous les murs
    if (!this.poses.length || oeil[1] > PLAFOND || (oeil[1] < 0 && Math.hypot(oeil[0], oeil[2]) < R_MUR)) return
    this.actif = true
    let [ar, ax, az, al] = [0, 0, 0, 0]
    if (sujet[3] > 0) {
      const sx = sujet[0] - oeil[0]
      const sz = sujet[2] - oeil[2]
      ar = sujet[3] + FONDU
      al = Math.hypot(sx, sz)
      ax = al > 1e-6 ? sx / al : 1
      az = al > 1e-6 ? sz / al : 0
    }
    // tant que l'œil ne bouge pas, ce que l'on a cherché autour de lui reste vrai
    if (this.neuf || oeil[0] !== this.x || oeil[1] !== this.y || oeil[2] !== this.z || ar !== this.ar || al !== this.al || ax !== this.ax || az !== this.az) this.image++
    this.neuf = false
    this.x = oeil[0]
    this.y = oeil[1]
    this.z = oeil[2]
    this.ar = ar
    this.al = al
    this.ax = ax
    this.az = az
    // ── les fuseaux que le cadre découvre : à plat, celui de chacun de ses coins
    const dx = cible[0] - oeil[0]
    const dy = cible[1] - oeil[1]
    const dz = cible[2] - oeil[2]
    const plat = Math.hypot(dx, dz)
    const l = Math.hypot(plat, dy)
    const t = Math.tan(fov / 2)
    const devant = (plat - t * Math.abs(dy)) / l
    const large = devant > 0.05 ? Math.atan2(t * ratio, devant) : Math.PI
    this.de = 0
    this.nb = TOUR
    if (large < 1.5) {
      this.de = (Math.floor((Math.atan2(dz, dx) - large) / ANGLE) - 1 + 2 * TOUR) % TOUR
      this.nb = Math.ceil((2 * large) / ANGLE) + 3
    }
  }

  /** jusqu'où la vue est bouchée dans les huit fuseaux d'une botte, de l'œil vers le lointain */
  private tracer(g: number): void {
    this.quand[g] = this.image
    const { noeud, ample, cap, ligne, gerbe, x, y, z } = this
    const u0 = (x + DEMI) / CASE + 0.5
    const v0 = (z + DEMI) / CASE + 0.5
    const reste = this.cime * CASE - y
    const dedans = Math.abs(x) < DEMI - 1 && Math.abs(z) < DEMI - 1
    const b = g * K
    for (let i = g * 8; i < g * 8 + 8; i++) {
      const c = COS[i]
      const s = SIN[i]
      // tant que l'on traverse ce qui s'efface devant le sujet, ou le mur où l'œil est peut-être entré, rien ne compte
      let franc = FROLE
      if (this.ar) {
        const face = c * this.ax + s * this.az
        const cote = Math.abs(c * this.az - s * this.ax)
        franc = Math.max(this.ar, Math.min(face > 1e-6 ? this.al / face : 0, this.ar / Math.max(cote, 1e-6)))
      }
      // jusqu'au bord de la carte
      let bord = PORTEE
      if (c) bord = Math.min(bord, ((c > 0 ? DEMI - 1 : 1 - DEMI) - x) / c)
      if (s) bord = Math.min(bord, ((s > 0 ? DEMI - 1 : 1 - DEMI) - z) / s)
      const n = dedans ? rang(bord) + 1 : 0
      const cu = c / CASE
      const sv = s / CASE
      const q = i * K
      let saute = false
      let m = RIEN
      let avant = 0
      let k = 0
      while (k < n) {
        const d = LOIN[k]
        if (k >= LONGUES && !saute && avant > franc) {
          const t = cap[((z + DEMI + s * d) >> 1) * GROS + ((x + DEMI + c * d) >> 1)] * CASE - y
          if (t === -y || (t > 0 ? t * INV[k] : t * INV[Math.min(K - 1, k + 3)]) <= m) {
            for (const fin = Math.min(n, k + 4); k < fin; k++) ligne[q + k] = m
            avant = d
            continue
          }
        }
        const h = (d < MI ? noeud : ample)[((v0 + sv * d) | 0) * NOEUDS + ((u0 + cu * d) | 0)]
        if (avant <= franc) saute = h > 0
        else if (!h) saute = false
        else if (!saute) {
          const p = (h * CASE - y) * INV[k]
          if (p > m) m = p
        }
        ligne[q + k++] = m
        avant = d
        // même le plus haut des murs, plus loin, ne dépasserait plus
        if (m > RIEN && m * d >= reste) break
      }
      if (k < K) ligne.fill(m, q + k, q + K)
    }
    for (let k = 0, q = b * 8; k < K; k++, q++) {
      let m = ligne[q]
      for (let e = q + K; e < q + 8 * K; e += K) if (ligne[e] < m) m = ligne[e]
      gerbe[b + k] = m
    }
  }

  /** cette boîte est-elle tout entière derrière un mur ? Un doute vaut non */
  cache(b: Boite): boolean {
    if (!this.actif) return false
    const x0 = b[0] - LARGE - this.x
    const x1 = b[3] + LARGE - this.x
    const z0 = b[2] - LARGE - this.z
    const z1 = b[5] + LARGE - this.z
    const y = b[4] + HAUT - this.y
    const ex = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0
    const ez = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0
    const lx = Math.max(-x0, x1)
    const lz = Math.max(-z0, z1)
    // la plus forte pente de son sommet : de près s'il est au-dessus de l'œil, de loin sinon
    const loin = y > 0 ? 0 : y / Math.sqrt(lx * lx + lz * lz)
    const { gerbe, ligne, quand, image, de } = this
    // droit vers son milieu d'abord : presque tout ce qui se voit se voit déjà là
    let j = Math.floor(Math.atan2(z0 + z1, x0 + x1) / ANGLE)
    if (j < 0) j += TOUR
    let g = j >> 3
    let d = Math.max(ex * ICOS[j], ez * ISIN[j])
    let r = rang(d)
    if (r < 0) return false
    if ((j >= de ? j - de : j - de + TOUR) < this.nb) {
      if (quand[g] !== image) this.tracer(g)
      if (ligne[j * K + r] < (y > 0 ? y / d : loin)) return false
    }
    // les deux coins qui bornent la boîte vue de l'œil, dans l'ordre où l'angle croît
    let ux = x0
    let uz = z0
    let vx = x0
    let vz = z1
    if (x0 > 0) {
      if (z0 > 0) ux = x1
      if (z1 < 0) vx = x1
    } else if (x1 < 0) {
      ux = z1 < 0 ? x0 : x1
      uz = z1
      vx = z0 > 0 ? x0 : x1
      vz = z0
    } else if (z0 > 0) {
      ux = x1
      vz = z0
    } else if (z1 < 0) {
      uz = z1
      vx = x1
    } else return false
    const a = Math.floor(Math.atan2(uz, ux) / ANGLE)
    let n = Math.floor(Math.atan2(vz, vx) / ANGLE) - a
    if (n < 0) n += TOUR
    // seuls comptent les fuseaux de l'image ; une boîte qui fait le tour et revient par l'autre bord les prend tous
    let e = (a - this.de + 2 * TOUR) % TOUR
    let f = e + n
    if (this.nb < TOUR) {
      if (f >= TOUR) {
        f = e < this.nb ? this.nb - 1 : Math.min(f - TOUR, this.nb - 1)
        e = 0
      } else if (e >= this.nb) return false
      else f = Math.min(f, this.nb - 1)
    }
    for (let i = de + e, fin = de + f; i <= fin; ) {
      j = i >= TOUR ? i - TOUR : i
      g = j >> 3
      if (quand[g] !== image) this.tracer(g)
      d = Math.max(ex * GCOS[g], ez * GSIN[g])
      r = rang(d)
      if (r < 0) return false
      const bout = i + 8 - (j & 7)
      if (gerbe[g * K + r] >= (y > 0 ? y / d : loin)) {
        i = bout
        continue
      }
      for (; i < bout && i <= fin; i++, j++) {
        d = Math.max(ex * ICOS[j], ez * ISIN[j])
        r = rang(d)
        if (ligne[j * K + r] < (y > 0 ? y / d : loin)) return false
      }
    }
    return true
  }
}

/** fait sonder les édifices l'un après l'autre, sur un fil à part (voir sonde.ts), et le congédie quand il n'y en a plus */
export class Sondeur {
  private file: { o: Bati; m: Maillage; idx: ArrayLike<number>; terrain: boolean; cle: string }[] = []
  private fil: Worker | null = null
  private occupe = false
  private sans = typeof Worker === 'undefined'
  private sol: Float32Array | null = null

  demander(cle: string, o: Bati, m: Maillage): void {
    if (this.sans) return
    const q = { cle, o, m, idx: m.appret?.idx ?? m.idx, terrain: cle === 'terrain' }
    // tout le reste s'y mesure
    if (q.terrain) this.file.unshift(q)
    else this.file.push(q)
  }
  /** à chaque image où rien d'autre ne presse */
  avancer(): void {
    if (this.occupe || this.sans) return
    const q = this.file.shift()
    if (!q) return this.fermer()
    const { o, m, idx, terrain } = q
    // un chantier l'a changé depuis : sa liste ne dirait plus la vérité
    if (o.mort || idx !== (m.appret?.idx ?? m.idx) || (!terrain && !this.sol)) return
    const bornes = m.bornes?.[2] === idx.length ? m.bornes : undefined
    try {
      const neuf = !this.fil
      const fil = (this.fil ??= new Worker(new URL('./sonde.ts', import.meta.url), { type: 'module' }))
      fil.onmessage = ({ data: [plein, sol] }: MessageEvent<Sonde>) => {
        this.occupe = false
        if (sol) this.sol = sol
        if (plein && !o.mort) o.plein = plein
      }
      // pas de fil à part ici : on dessinera tout, comme avant
      fil.onerror = () => {
        this.sans = true
        this.fermer()
      }
      const lot: ASonder = { tampon: m.tampon().slice(), idx: Uint32Array.from(idx), de: bornes?.[0] ?? 0, fin: bornes?.[1] ?? idx.length, terrain, pan: panDe(q.cle), sol: neuf && !terrain ? this.sol! : undefined }
      this.occupe = true
      fil.postMessage(lot, [lot.tampon.buffer, lot.idx.buffer])
    } catch {
      this.sans = true
      this.fermer()
    }
  }
  fermer(): void {
    this.fil?.terminate()
    this.fil = null
    this.occupe = false
    if (this.sans) this.file = []
  }
}
