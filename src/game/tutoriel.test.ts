import { describe, expect, it } from 'vitest'
import { ETAPES, auTelephone } from './tutoriel'

describe('la leçon au téléphone', () => {
  const SOURIS = /[Ss]ouris|[Mm]olette|[Cc]li[cq]|touches? \d|Échap(?!p)|clavier|curseur/

  it('ne parle ni de souris ni de clavier', () => {
    for (const e of ETAPES.map(auTelephone)) expect([e.ordre ?? '', ...e.texte].join(' '), e.id).not.toMatch(SOURIS)
  })
  it('garde les mêmes étapes, les mêmes cibles et les mêmes gestes attendus', () => {
    for (const e of ETAPES) {
      const t = auTelephone(e)
      expect([t.id, t.cibles, t.fait, t.voir, !!t.ordre]).toEqual([e.id, e.cibles, e.fait, e.voir, !!e.ordre])
    }
  })
  it('dit le geste qui reste à faire quand un panneau couvre l’écran', () => {
    for (const e of ETAPES) if (e.cibles?.some((c) => /^(panneau|recensement|modale-)/.test(c))) expect(e.tel?.dedans, e.id).toBeTruthy()
  })
})
