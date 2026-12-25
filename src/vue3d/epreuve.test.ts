import { describe, expect, it } from 'vitest'
import { COTE } from './carreaux'
import { eprouver, Papier, type Verdict } from './epreuve'
import moteur from './moteur.ts?raw'

/** déroule l'épreuve ; `entre` : ce qui se passe d'une image à l'autre */
const passer = (b: Papier, entre: () => void = () => {}): Verdict & { tours: number } => {
  const g = eprouver(b)
  for (let tours = 1; ; tours++) {
    const { value, done } = g.next()
    if (done) return { ...value, tours }
    if (tours > 40) throw new Error('l’épreuve ne finit pas')
    entre()
  }
}

/** ce que fait le pilote d'un Adreno : vers quelque couche que l'on recopie, c'est la première qui reçoit */
class Adreno extends Papier {
  recopier(_: number, c: number): void {
    super.recopier(0, c)
  }
}
/** le même, quand les carreaux se gardent et se remettent par recopie : le jeu du 24 décembre 2026, dont la réserve était la dernière couche */
class Avant extends Papier {
  private bout(de: number, vers: number, l: Uint8Array): void {
    const c = Float32Array.from(this.l[de])
    // toujours vers la première, quoi que l'on demande
    void vers
    l.forEach((v, i) => v && (this.l[0][i] = c[i]))
  }
  garder(k: number, l: Uint8Array): void {
    this.bout(k, this.cartes - 1, l)
  }
  remettre(k: number, l: Uint8Array): void {
    this.bout(this.cartes - 1, k, l)
  }
}

describe('l’épreuve des ombres', () => {
  it('une carte sans défaut la passe, en une douzaine d’images', () => {
    const v = passer(new Papier(4))
    expect(v).toMatchObject({ ombres: 'saines', recopie: 'juste' })
    expect(v.tours).toBeLessThan(15)
  })

  it('elle relit sur huit bits sans rien confondre', () => {
    const b = new (class extends Papier {
      lire() {
        return Float32Array.from(super.lire()!, (v) => Math.round(v * 255) / 255)
      }
    })(4)
    expect(passer(b).ombres).toBe('saines')
  })

  it('elle dit si le pilote se trompe de couche ; les ombres, qui ne s’en servent plus, n’en souffrent pas', () => {
    expect(passer(new Adreno(4))).toMatchObject({ ombres: 'saines', recopie: 'couche 0' })
  })

  it('elle aurait vu le défaut de décembre', () => {
    expect(passer(new Avant(4)).ombres).toBe('prudentes')
  })

  it.each([0, 1, 2, 3])('elle voit la carte %i perdre d’une image à l’autre ce qu’on y a peint', (k) => {
    const b = new Papier(4)
    expect(passer(b, () => b.effacer(k)).ombres).toBe('prudentes')
  })

  it.each([
    ['ne s’efface pas', class extends Papier { effacer() {} }],
    ['ne garde rien', class extends Papier { garder() {} }],
    ['ne remet rien', class extends Papier { remettre() {} }],
    ['ne relit que du vide', class extends Papier { lire() { return new Float32Array(this.cartes * COTE * COTE) } }],
  ] as const)('une carte qui %s se fait prendre', (_, C) => {
    expect(passer(new (C as typeof Papier)(4)).ombres).toBe('prudentes')
  })
})

describe('les cartes d’ombre du moteur', () => {
  // la seule recopie permise vers une couche est celle de l'épreuve, qui dit où elle tombe
  it('ne reçoivent jamais rien par recopie', () => {
    const vers = [...moteur.matchAll(/bindFramebuffer\(gl\.DRAW_FRAMEBUFFER, (.+?)\)\r?\n/g)].map((m) => m[1])
    expect(vers.sort()).toEqual(['this.hdr.fb', 'this.ombreFbs[k]'])
    const l = moteur.split(/\r?\n/)
    const ou = l.findIndex((x) => x.includes('gl.DRAW_FRAMEBUFFER, this.ombreFbs[k]'))
    expect(l.slice(ou - 6, ou).some((x) => x.includes('recopier: (k, c)'))).toBe(true)
    // et personne n'appelle celle de l'épreuve en jeu
    expect(moteur).not.toMatch(/\.recopier\(/)
    expect(moteur).not.toMatch(/copyTexSubImage3D/)
  })
})
