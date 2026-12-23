import type { ReactNode } from 'react'
import type { ResourceId } from '../../game/types'
import { Icone } from './Icones'
import { lie } from './nombre'

export interface Bout {
  t: string
  /** ce qu'on perd, ce qu'on gagne, un danger, un dieu, un mot qui compte */
  k?: 'perte' | 'gain' | 'danger' | 'dieu' | 'cle'
  res?: ResourceId | 'faveur'
}

const RES = 'bois|pierre|grain|bronze|faveur'
const DIEUX = 'Zeus|Athéna|Poséidon|Arès|Apollon|Artémis|Hermès|Hadès|Héra|Aphrodite|Asclépios'
const DANGERS =
  'morte?s?|meurt|meurent|tuée?s?|périt|périssent|fièvre|peste|famine|disette|sécheresse|émeute|mutins?|torches?|incendie|brûlée?s?|brûlent|brèches?|pillée?s?|pillards?|pillage|trahison|trahi|parjure|désert(?:é|ent|eurs?)|révolte|menace|malédiction|empoisonnée?s?|voleurs?|volée?s?|malades?|sang'
const CLES =
  'agora|remparts?|murailles?|temple|autel|forge|caserne|greniers?|ferme|carrière|scierie|port|redoute|garnison|soldats?|lanciers?|archers?|hoplites?|habitants?|villageois|réfugiés?|enfants|héros|Achéens?|achéens?|achéennes?|Troyens?|Troie'
// ni au milieu d'un mot, ni dans un intervalle ou un mot composé
const MOT = (m: string) => `(?<![\\p{L}\\d-])(?:${m})(?![\\p{L}\\d])`
const TOUT = new RegExp(
  [
    // « ambiance −7 », « Zeus +5 », « Remparts −20 % »
    `(?<quoi>${MOT(`[Aa]mbiance|[Pp]opulation|[Mm]enace|[Rr]emparts|${DIEUX}`)}) (?<s1>[−+-])\\d+(?: ?%)?`,
    // « −30 grain », « +2 lanciers », « −15 % »
    `(?<![\\p{L}\\d])(?<s2>[−+-])\\d+(?:[.,]\\d+)?(?: ?%)?(?: (?:(?<r1>${RES})|population|habitants?|soldats?|lanciers?|archers?|hoplites?|malades?)(?!\\p{L}))?`,
    // « 40 de grain »
    `(?<n>(?<![\\p{L}\\d])\\d+ (?:de )?(?<r2>${RES})(?!\\p{L}))`,
    `(?<dieu>${MOT(DIEUX)})`,
    `(?<danger>${MOT(DANGERS)})`,
    `(?<res>${MOT(RES)})`,
    `(?<cle>${MOT(CLES)})`,
  ].join('|'),
  'gu',
)

/** découpe une phrase : chaque nombre qui compte et chaque mot clé à part, le texte entier reste le même */
export function bouts(texte: string): Bout[] {
  const l: Bout[] = []
  let i = 0
  for (const m of texte.matchAll(TOUT)) {
    const g = m.groups!
    if (m.index > i) l.push({ t: texte.slice(i, m.index) })
    const signe = g.s1 ?? g.s2
    // plus de menace ou de malades, c'est une perte
    const envers = /menace|malade/i.test(m[0])
    l.push({
      t: m[0],
      k: signe ? ((signe === '+') !== envers ? 'gain' : 'perte') : g.dieu ? 'dieu' : g.danger ? 'danger' : 'cle',
      res: (g.r1 ?? g.r2) as Bout['res'],
    })
    i = m.index + m[0].length
  }
  if (i < texte.length) l.push({ t: texte.slice(i) })
  return l
}

/** un texte du jeu, ses pertes en rouge, ses gains en vert, ses mots clés relevés */
export function Colore({ children }: { children: string }): ReactNode {
  return bouts(children).map((b, i) =>
    b.k ? (
      <b key={i} className={`mot-${b.k}`}>
        {b.t.replaceAll(' ', '\u00a0')}
        {b.res && <Icone id={b.res} taille={15} />}
      </b>
    ) : (
      lie(b.t)
    ),
  )
}
