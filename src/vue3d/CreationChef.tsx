import { useEffect, useState } from 'react'
import { allureAuHasard, assainirAllure, BARBES, CARRURES, COIFFURES, ETOFFES, PARURES, PEAUX, POILS, SILHOUETTES, type Allure } from '../game/allure'
import { NOMS_FEMININS } from '../game/data'
import { ageDuChef, type Chef } from '../game/successions'
import { jourDe, useGame } from '../game/store'

interface Props {
  chef: Chef
  essayer: (a: Allure) => void
  cadrer: (distance: number) => void
  fermer: () => void
  /** quand le chef a déjà un visage, on peut ressortir sans rien changer */
  renoncer?: () => void
}

/** donner au chef son nom et son visage ; on se voit en même temps, debout dans sa cité */
export function CreationChef({ chef, essayer, cadrer, fermer, renoncer }: Props) {
  const [nom, setNom] = useState(chef.nom)
  const [a, setA] = useState<Allure>(() => {
    const { allure } = useGame.getState().dynastie
    // premier visage : on part du prénom, et l'on change ce qu'on veut
    return allure || !NOMS_FEMININS.has(chef.nom) ? assainirAllure(allure) : { ...assainirAllure(null), barbe: 'aucune', coiffure: 'chignon' }
  })
  const age = useGame((s) => ageDuChef(chef, jourDe(s)))
  useEffect(() => {
    essayer(a)
  }, [a]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!renoncer) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && renoncer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [renoncer])
  const poser = <K extends keyof Allure>(k: K, v: Allure[K]) => setA((x) => ({ ...x, [k]: v }))

  const liste = <K extends 'silhouette' | 'carrure' | 'coiffure' | 'barbe' | 'parure'>(k: K, titre: string, t: Record<Allure[K], string>, pres: number) => (
    <fieldset onPointerEnter={() => cadrer(pres)} onFocus={() => cadrer(pres)}>
      <legend>{titre}</legend>
      <div>
        {(Object.keys(t) as Allure[K][]).map((v) => (
          <button key={v} type="button" aria-pressed={a[k] === v} onClick={() => poser(k, v)}>
            {t[v]}
          </button>
        ))}
      </div>
    </fieldset>
  )
  const teintes = (k: 'peau' | 'poil' | 'tunique' | 'cape', titre: string, l: string[], pres: number) => (
    <fieldset onPointerEnter={() => cadrer(pres)} onFocus={() => cadrer(pres)}>
      <legend>{titre}</legend>
      <div>
        {k === 'cape' && (
          <button type="button" aria-pressed={a.cape === null} onClick={() => poser('cape', null)}>
            Sans
          </button>
        )}
        {l.map((c, i) => (
          <button key={c} type="button" className="teinte" style={{ background: c }} aria-label={`${titre}, teinte ${i + 1}`} aria-pressed={a[k] === c} onClick={() => poser(k, c)} />
        ))}
      </div>
    </fieldset>
  )

  return (
    <form
      className="v3d-creation"
      aria-label="Votre chef"
      onSubmit={(e) => {
        e.preventDefault()
        useGame.getState().faconnerChef(nom, a)
        fermer()
      }}
    >
      <h2>Votre chef</h2>
      <p>
        {age} ans, maison {chef.lignee}. L’apparence ne change rien aux règles : choisissez ce qui vous plaît.
      </p>
      <label>
        Nom
        <input value={nom} maxLength={24} onChange={(e) => setNom(e.target.value)} />
      </label>
      {liste('silhouette', 'Tenue', SILHOUETTES, 2.6)}
      {liste('carrure', 'Carrure', CARRURES, 2.6)}
      {teintes('tunique', 'Étoffe', ETOFFES, 2.6)}
      {teintes('cape', 'Cape', ETOFFES, 2.6)}
      {liste('coiffure', 'Cheveux', COIFFURES, 1.05)}
      {teintes('poil', 'Teinte des cheveux', POILS, 1.05)}
      {liste('barbe', 'Barbe', BARBES, 1.05)}
      {teintes('peau', 'Peau', PEAUX, 1.05)}
      {liste('parure', 'Parure', PARURES, 1.05)}
      <footer>
        {renoncer && (
          <button type="button" onClick={renoncer}>
            Annuler
          </button>
        )}
        <button type="button" onClick={() => setA(allureAuHasard())}>
          Au hasard
        </button>
        <button type="submit" className="principal" disabled={!nom.trim()}>
          Prendre le sceptre
        </button>
      </footer>
    </form>
  )
}
