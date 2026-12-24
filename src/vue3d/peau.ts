import type { Boite } from './morceaux'

/*
 * LA PEAU DU SOL. Peindre l'herbe, la terre, les dalles et la roche demande une trentaine de lectures et
 * neuf nappes de hasard par pixel : c'était, à chaque image, un tiers à la moitié du travail de la carte
 * graphique, pour un sol qui ne change pas. On le peint donc par carreaux, une fois, à la finesse où
 * l'œil les voit ; l'image n'a plus qu'à les relire et à les éclairer.
 *
 * Les carreaux forment une pyramide : cinquante centimètres de côté au premier niveau, le double au
 * suivant, un kilomètre au dernier. Chacun fait 128 points. On ne peint que ceux qui se voient, du plus
 * large au plus fin : tant qu'un carreau manque, celui du dessus le remplace, un peu plus flou.
 */

/** le côté d'un carreau en points, et le bord qu'il partage avec ses voisins pour se lisser sans couture */
export const CARREAU = 128
export const BORD = 2
export const UTILE = CARREAU - 2 * BORD
/** le côté au monde d'un carreau du premier niveau, en mètres, et combien de niveaux */
export const COTE0 = 0.5
export const NIVEAUX = 12
/** la table des carreaux, par niveau : elle s'enroule sur elle-même */
export const TABLE = 64
/** les carreaux sont rangés sur tant de colonnes */
export const COLONNES = 32
const VIDE = 0xffffffff

export const coteDe = (n: number): number => COTE0 * 2 ** n
/** ce que couvre un point d'un carreau de ce niveau, en mètres */
export const pointDe = (n: number): number => coteDe(n) / UTILE
const cleDe = (n: number, i: number, j: number): number => n * 2 ** 26 + (i + 4096) * 8192 + (j + 4096)

export interface Carreau {
  n: number
  i: number
  j: number
  /** à quelle distance de l'œil */
  d: number
  place: number
}

/** la case du relevé des hauteurs : 16 m, le niveau 5 ; il en faut 160 de côté pour aller au bout de l'horizon */
const CASE = 5
const LARGEUR = 160
/** jusqu'où montent et descendent les terres, case par case : un carreau hors du cadre ne se peint pas */
export class Hauteurs {
  private bas: Float32Array[] = []
  private hauts: Float32Array[] = []
  private monte = false
  constructor() {
    for (let n = CASE; n < NIVEAUX; n++) {
      const c = Math.ceil(LARGEUR / 2 / 2 ** (n - CASE)) * 2
      this.bas.push(new Float32Array(c * c).fill(1e9))
      this.hauts.push(new Float32Array(c * c).fill(-1e9))
    }
  }
  /** une terre tient dans cette boîte */
  noter(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    const [t, m] = [coteDe(CASE), LARGEUR / 2]
    const borner = (v: number) => Math.min(LARGEUR - 1, Math.max(0, Math.floor(v / t) + m))
    const [i0, i1, j0, j1] = [borner(x0), borner(x1), borner(z0), borner(z1)]
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * LARGEUR + i
        if (y0 < this.bas[0][k]) this.bas[0][k] = y0
        if (y1 > this.hauts[0][k]) this.hauts[0][k] = y1
      }
    this.monte = false
  }
  /** toutes les terres d'un modèle, triangle par triangle : `pas` flottants par sommet, la place d'abord */
  relever(f: Float32Array, pas: number, idx: ArrayLike<number>): this {
    for (let q = 0; q < idx.length; q += 3) {
      const [a, b, c] = [idx[q] * pas, idx[q + 1] * pas, idx[q + 2] * pas]
      const p = (k: number) => Math.min(f[a + k], f[b + k], f[c + k])
      const g = (k: number) => Math.max(f[a + k], f[b + k], f[c + k])
      this.noter(p(0), p(1), p(2), g(0), g(1), g(2))
    }
    return this
  }
  /** y ajoute ce qu'un autre a relevé */
  joindre(o: Hauteurs): this {
    for (let k = 0; k < this.bas[0].length; k++) {
      this.bas[0][k] = Math.min(this.bas[0][k], o.bas[0][k])
      this.hauts[0][k] = Math.max(this.hauts[0][k], o.hauts[0][k])
    }
    this.monte = false
    return this
  }
  private monter(): void {
    this.monte = true
    for (let n = 1; n < this.bas.length; n++) {
      const [d, c] = [Math.sqrt(this.bas[n - 1].length), Math.sqrt(this.bas[n].length)]
      this.bas[n].fill(1e9)
      this.hauts[n].fill(-1e9)
      for (let j = 0; j < d; j++)
        for (let i = 0; i < d; i++) {
          const k = (Math.floor((j - d / 2) / 2) + c / 2) * c + Math.floor((i - d / 2) / 2) + c / 2
          this.bas[n][k] = Math.min(this.bas[n][k], this.bas[n - 1][j * d + i])
          this.hauts[n][k] = Math.max(this.hauts[n][k], this.hauts[n - 1][j * d + i])
        }
    }
  }
  /** du plus bas au plus haut de ce carreau ; rien là où il n'y a pas de terre */
  entre(n: number, i: number, j: number): [number, number] | undefined {
    if (!this.monte) this.monter()
    const s = Math.max(0, CASE - n)
    const l = Math.max(0, n - CASE)
    const c = Math.sqrt(this.bas[l].length)
    const [a, b] = [(i >> s) + c / 2, (j >> s) + c / 2]
    if (a < 0 || b < 0 || a >= c || b >= c) return undefined
    const k = b * c + a
    return this.bas[l][k] > this.hauts[l][k] ? undefined : [this.bas[l][k], this.hauts[l][k]]
  }
}

export interface Regardant {
  oeil: readonly [number, number, number]
  /** droit devant, de longueur un */
  avant: readonly [number, number, number]
  /** ce que couvre un pixel à un mètre de l'œil */
  finesse: number
  /** combien de lectures le shader s'accorde le long du regard : voir `peau` */
  lectures: number
}

/**
 * Les carreaux que montre cette vue, du plus large au plus fin. On descend d'un niveau tant que le carreau
 * serait plus grossier que l'écran ; de biais, un pixel couvre une longue bande de terre, et le carreau
 * peut l'être d'autant plus.
 */
export function viser(releve: Hauteurs, { oeil, avant, finesse, lectures }: Regardant, vu: (b: Boite) => boolean): Carreau[] {
  const l: Carreau[] = []
  const descendre = (n: number, i: number, j: number) => {
    const y = releve.entre(n, i, j)
    if (!y) return
    const t = coteDe(n)
    const b: Boite = [i * t, y[0], j * t, (i + 1) * t, y[1], (j + 1) * t]
    if (!vu(b)) return
    const ecart = (k: number) => Math.max(b[k] - oeil[k], 0, oeil[k] - b[k + 3])
    const d = Math.hypot(ecart(0), ecart(1), ecart(2))
    l.push({ n, i, j, d, place: -1 })
    if (!n) return
    // la profondeur la plus proche du carreau, puis l'angle sous lequel on le voit
    let z = -avant[0] * oeil[0] - avant[1] * oeil[1] - avant[2] * oeil[2]
    for (let k = 0; k < 3; k++) z += avant[k] * b[avant[k] > 0 ? k : k + 3]
    const relief = y[1] - y[0]
    const ras = Math.max(1, oeil[1] - (y[0] + y[1]) / 2) / Math.max(1, d) + (relief > 4 ? relief / Math.max(t, coteDe(CASE)) : 0)
    const besoin = Math.max(z, 0.3) * finesse * Math.max(1, 1 / (lectures * ras))
    if (pointDe(n) > besoin) for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) descendre(n - 1, i * 2 + a, j * 2 + c)
  }
  const h = NIVEAUX - 1
  for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) descendre(h, i, j)
  return l
}

/** où sont rangés les carreaux déjà peints, et ce que le shader lit pour les retrouver */
export class Registre {
  readonly table = new Uint32Array(TABLE * TABLE * NIVEAUX).fill(VIDE)
  /** les niveaux dont la table a changé depuis qu'on l'a envoyée */
  readonly change = new Set<number>()
  private ou = new Map<number, number>()
  private cles: Float64Array
  private vus: Int32Array
  private versions: Float64Array
  private image = 0
  /** des carreaux manquent de place : on se contente d'un sol plus grossier */
  plein = false
  /** combien de carreaux de cette vue restent à peindre */
  manque = 0

  constructor(readonly places: number) {
    this.cles = new Float64Array(places).fill(-1)
    this.vus = new Int32Array(places).fill(-1)
    this.versions = new Float64Array(places).fill(-1)
  }

  private ecrire(cle: number, place: number): void {
    const n = Math.floor(cle / 2 ** 26)
    const i = (Math.floor(cle / 8192) % 8192) - 4096
    const j = (cle % 8192) - 4096
    const k = n * TABLE * TABLE + (j & (TABLE - 1)) * TABLE + (i & (TABLE - 1))
    const v = (place | ((i & 2047) << 10) | ((j & 2047) << 21)) >>> 0
    // deux carreaux d'un même niveau peuvent se disputer la case, à plus de trente mètres l'un de l'autre :
    // celui qui s'en va n'efface que la sienne
    if (place >= 0) this.table[k] = v
    else if ((this.table[k] >>> 10) === (((i & 2047) << 10) | ((j & 2047) << 21)) >>> 10 >>> 0) this.table[k] = VIDE
    this.change.add(n)
  }

  /**
   * Ceux de `voulus` qu'il faut peindre à cette image : d'abord ce qui manque, du plus large au plus fin,
   * `neufs` au plus ; puis ce qui a vieilli, du plus proche au plus lointain, tant qu'il n'y en a pas
   * `repris` en tout. Leur place est prise au retour.
   */
  choisir(voulus: Carreau[], version: (c: Carreau) => number, neufs: number, repris = neufs): Carreau[] {
    this.image++
    const manquants: Carreau[] = []
    const vieux: Carreau[] = []
    for (const c of voulus) {
      const p = this.ou.get(cleDe(c.n, c.i, c.j))
      if (p === undefined) manquants.push(c)
      else {
        c.place = p
        this.vus[p] = this.image
        if (this.versions[p] !== version(c)) vieux.push(c)
      }
    }
    this.manque = manquants.length + vieux.length
    this.plein = voulus.length > this.places
    manquants.sort((a, b) => b.n - a.n || a.d - b.d)
    const l: Carreau[] = []
    if (manquants.length) {
      // les places que personne ne regarde, la plus ancienne d'abord
      const libres = [...this.vus.keys()].filter((p) => this.vus[p] < this.image).sort((a, b) => this.vus[a] - this.vus[b])
      for (const c of manquants.slice(0, neufs)) {
        const p = libres.shift()
        if (p === undefined) break
        if (this.cles[p] >= 0) {
          this.ou.delete(this.cles[p])
          this.ecrire(this.cles[p], -1)
        }
        const cle = cleDe(c.n, c.i, c.j)
        this.cles[p] = cle
        this.vus[p] = this.image
        this.ou.set(cle, p)
        this.ecrire(cle, p)
        c.place = p
        l.push(c)
      }
    }
    vieux.sort((a, b) => a.d - b.d)
    l.push(...vieux.slice(0, Math.max(0, repris - l.length)))
    for (const c of l) this.versions[c.place] = version(c)
    return l
  }

  /** l'image change d'un coup (une ouverture, une autre contrée) : plus de la moitié de ce qu'elle demande n'a jamais été peint */
  coupe(voulus: readonly Carreau[]): boolean {
    let n = 0
    for (const c of voulus) if (!this.ou.has(cleDe(c.n, c.i, c.j))) n++
    return n > voulus.length / 2
  }

  /** ce que le shader trouverait en ce point, à ce niveau : pour les tests */
  lire(n: number, x: number, z: number): number {
    const [i, j] = [Math.floor(x / coteDe(n)), Math.floor(z / coteDe(n))]
    const v = this.table[n * TABLE * TABLE + (j & (TABLE - 1)) * TABLE + (i & (TABLE - 1))]
    return v !== VIDE && ((v >>> 10) & 2047) === (i & 2047) && v >>> 21 === (j & 2047) ? v & 1023 : -1
  }
}

/** ce qu'il faut au shader pour relire la peau ; demande les précisions des tableaux entiers. Voir `Moteur.peindrePeau` */
export const PEAU = /* glsl */ `
uniform highp usampler2DArray uTable;
uniform sampler2D uPeauA, uPeauB, uPeauC;
uniform vec4 uPeau; // de combien l'on se contente de moins fin que l'écran ; combien de lectures au plus le long du regard ; largeur et hauteur du rangement, en carreaux
bool carreau(vec2 W, int n, out vec2 uv){
  vec2 q=W/(${COTE0.toFixed(1)}*exp2(float(n))); ivec2 c=ivec2(floor(q)); uint e=texelFetch(uTable,ivec3(c&${TABLE - 1},n),0).r;
  if(e==0xffffffffu||(e>>10)!=(uint(c.x&2047)|(uint(c.y&2047)<<11))) return false;
  uint p=e&1023u; uv=(vec2(float(p%${COLONNES}u),float(p/${COLONNES}u))+(${BORD}.+fract(q)*${UTILE}.)/${CARREAU}.)/uPeau.zw; return true; }
void lirePeau(vec2 W, int n, bool temps, float poids, inout vec4 a, inout vec4 b, inout vec4 c){
  vec2 uv=vec2(0.); for(int i=0;i<${NIVEAUX};i++){ if(n>=${NIVEAUX}) return; if(carreau(W,n,uv)) break; n++; }
  a+=textureLod(uPeauA,uv,0.)*poids; b+=textureLod(uPeauB,uv,0.)*poids; if(temps) c+=textureLod(uPeauC,uv,0.)*poids; }
void peau(vec2 W, vec2 gx, vec2 gy, bool temps, out vec4 a, out vec4 b, out vec4 c){
  float lx=length(gx), ly=length(gy), grand=max(max(lx,ly),1e-5), petit=abs(gx.x*gy.y-gx.y*gy.x)/grand; vec2 axe=lx>ly?gx:gy;
  // vu de biais, un pixel s'étire : on lit plusieurs fois le long du regard plutôt que de tout flouter
  float voulu=max(petit,grand/uPeau.y)*uPeau.x, nb=clamp(ceil(grand/voulu-.25),1.,uPeau.y);
  float l=clamp(log2(voulu*${(1 / pointDe(0)).toFixed(4)}),0.,${NIVEAUX - 1}.), f=smoothstep(.55,1.,fract(l)); int n=int(l);
  a=b=c=vec4(0.);
  for(int i=0;i<6;i++){ if(float(i)>=nb) break; vec2 w=W+axe*((float(i)+.5)/nb-.5);
    lirePeau(w,n,temps,(1.-f)/nb,a,b,c); if(f>0.) lirePeau(w,n+1,temps,f/nb,a,b,c); }
}
`
