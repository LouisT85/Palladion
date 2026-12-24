/*
 * LE RIDEAU. Lever le rideau trop tôt coûtait cher : tant que les modèles de loin ne sont pas taillés, une image pèse
 * le double, et les premières secondes de jeu saccadaient ; pire, la qualité se réglait sur elles. On attend donc que
 * tout soit prêt, et l'on dit au joueur ce qu'on fait et combien il en reste.
 */

/** ce que l'on attend des modèles de loin, en ms au plus : quand on va mesurer la carte, il les faut tous ; une carte d'ordinateur s'en passe */
export const PATIENCE = { mesure: 25000, telephone: 12000, ordinateur: 0 }
/** jusqu'où va la jauge à la fin de chaque étape : bâtir, tailler, mesurer */
const BORNES = [0.5, 0.8, 1]

export class Ouverture {
  mot = ''
  /** de 0 à 1 ; elle n'avance que dans un sens */
  part = 0
  private depuis = -1
  private debut = -1
  private plus = 0
  private pas = 0

  constructor(private batir: string) {
    this.mot = batir
  }
  private vers(etape: number, u: number, mot: string): void {
    const de = etape ? BORNES[etape - 1] : 0
    this.mot = mot
    this.part = Math.max(this.part, de + (BORNES[etape] - de) * Math.min(1, Math.max(0, u)))
  }
  /** on bâtit : nul ne sait combien il en reste, la jauge ralentit en approchant de sa borne */
  chantier(ms: number): void {
    if (this.debut < 0) this.debut = ms
    this.vers(0, 1 - Math.exp(-(ms - this.debut) / 5000), this.batir)
  }
  /** vrai quand les `reste` modèles de loin sont prêts, ou qu'on a assez attendu */
  tailler(ms: number, reste: number, patience: number): boolean {
    if (this.depuis < 0) this.depuis = ms
    this.plus = Math.max(this.plus, reste)
    if (!reste || ms - this.depuis >= patience) return true
    this.vers(1, 1 - reste / this.plus, 'On polit les façades…')
    return false
  }
  /** la mesure de la carte : une dizaine à une trentaine de pas */
  mesurer(): void {
    this.vers(2, 1 - 0.93 ** ++this.pas, 'On règle l’image pour votre écran, une fois pour toutes…')
  }
}

/** à chaque image, sans repasser par React : la page a mieux à faire à ce moment-là */
export function attendre(boite: HTMLDivElement | null, o: Ouverture): void {
  const [p, jauge] = [boite?.firstElementChild, boite?.lastElementChild?.firstElementChild as HTMLElement | null | undefined]
  if (!p || !jauge) return
  if (p.textContent !== o.mot) p.textContent = o.mot
  const t = `scaleX(${o.part.toFixed(3)})`
  if (jauge.style.transform !== t) jauge.style.transform = t
}
