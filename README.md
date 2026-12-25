# PALLADION - Chroniques de la guerre de Troie

Français | [English](README.en.md)

> Le *Palladion* : la statue d'Athéna tombée du ciel - tant qu'elle se tient dans la cité,
> Troie ne peut pas tomber. Un talisman divin qui conditionne la survie de la ville :
> exactement le pari de ce jeu, où votre relation aux dieux décide de votre résistance
> aux assauts.

**Jeu de gestion de village à l'époque de la guerre de Troie.** Bâtissez, défendez, honorez
les dieux - et regardez votre village **changer réellement d'apparence** à chaque
amélioration, à chaque saison, à chaque brèche. Puis publiez votre cité en un code de cent
vingt caractères, et laissez un ami venir s'y casser les dents.

**100 % front-end** (React + TypeScript + SVG + WebGL 2), sauvegarde locale, déployable en statique.
Zéro image, zéro son téléchargé : **tout est dessiné et synthétisé par le code** (seules les icônes
d'installation sont des PNG, tirées d'un dessin vectoriel).

**Jouer, sur téléphone ou ordinateur : <https://palladion.mtsoutienscolaire.workers.dev>**

| Du hameau…                                             | …à la cité de légende                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Village au premier printemps](docs/village-debut.jpg) | ![Cité complète, onze domaines au niveau 4](docs/village-max.jpg) |

## Ce qui rend PALLADION différent

### Le duel : raider le village d'un autre joueur, sans serveur

Le jeu n'a **ni serveur, ni compte**. Le multijoueur prend donc la forme du **courrier** :
trois codes qui voyagent en texte, dans un message, un mail, ce que vous voulez.

Vous **scellez votre carte de défense** - une centaine de caractères, `PALL-D1-AQBOGE…` - et
vous la donnez. Elle publie une **cible** : vos murs et leur structure du moment, vos tours,
la Redoute, les ouvrages intérieurs, votre garnison, **votre plan de défense entier**, vos
héros, le tempérament de votre chef. Elle ne contient ni vos réserves, ni vos chantiers, ni
vos habitants - la lire ne donne aucun moyen de reprendre votre règne.

Votre ami colle ce code chez lui, **voit votre cité avant de s'engager**, compose sa colonne,
choisit par quels pans il entre, et se bat **contre votre plan**. Il vous renvoie un rapport ;
**votre client rejoue l'assaut** depuis la graine qu'il contient et compare. « La simulation
confirme » → cela s'applique. Sinon → refusé, avec son motif.

L'anti-triche est donc la **reproductibilité**, pas une signature. Le même rapport présenté
deux fois est refusé ; un seul caractère changé est refusé ; un rapport qui ne correspond à
aucune carte que vous avez émise est refusé. Et le butin est plafonné, calculé sur la carte
**émise** : publier n'est jamais signer un chèque en blanc.

C'est aussi la première fois que le **plan de défense** que vous réglez en temps de paix
affronte quelqu'un.

### « La Chute » - une campagne en cinq actes

La campagne suit l'Iliade - les mille nefs, la colère d'Achille, sous les murs, le fleuve, le
cheval - mais d'un point de vue qui n'est pas celui de l'épopée : **vous n'êtes pas Troie**.
Vous tenez un village de la Troade sur la route des armées, et la grande guerre vous écrase
par accident.

Chaque acte **impose une situation héritée** plutôt qu'un départ à zéro : les bâtiments
debout, la garnison, la saison, le ciel, les relations divines - et jusqu'à un pan de mur déjà
à terre à l'acte IV, qui s'ouvre donc sur un siège en cours. Les objectifs ne demandent pas
des totaux mais **une manière de tenir** : « trois assauts sans qu'un seul pan cède », « un
assaut sans perdre un homme », « la quatrième tour avant la nuit du sac ». Chacun peut se
perdre, et l'on reprend l'acte, pas la campagne. Certains héros s'imposent sans rançon parce
que le récit les amène : Hector à l'acte III, Achille au IV, Énée et Cassandre dans les
cendres du V. Et chaque acte a **sa terre** : le sable de Sigée, la boue de dix ans de camp,
la poussière du siège, la crue du Scamandre, la cendre d'Ilion.

![Le prologue de l'acte I](docs/campagne.jpg)

### Zeus vous prend par la main

La première partie ne commence pas par un pavé d'aide : le maître de l'Olympe descend et fait
la leçon lui-même, en quinze étapes. À chaque fois, tout l'écran s'éteint **sauf ce qu'il faut
toucher** - et il ne suffit pas de cliquer « suivant » : les étapes qui comptent exigent le
geste. Bâtir la ferme, y placer un paysan, dresser l'enceinte, ouvrir le temple. On ne peut
ni se perdre, ni survoler.

![La leçon de Zeus](docs/tutoriel.jpg)

### Une évolution **visuelle** des bâtiments

Chaque bâtiment est dessiné **en SVG par code**, en volumes texturés (tuiles, pierre, chaume,
sillons) avec une apparence distincte par niveau. Les remparts passent de la palissade de
pieux → au muret de pierre sèche → à la muraille crénelée → aux hautes murailles « bâties par
Poséidon », avec un dessin propre à chaque niveau **des deux côtés du mur** : appareil et
archères au-dehors, éperons, abouts de chaînage et volées d'escalier au-dedans. Idem pour les
dix autres domaines. Les dégâts se voient et **restent** : fissures, pans effondrés, vantaux
arrachés - mais après un assaut, les bâtiments abattus **se relèvent d'eux-mêmes** en cinq
secondes jusqu'à leur niveau d'avant. Et le village **vit** : villageois qui flânent, char à
bœufs, chèvres, moutons, fumées et braseros.

### La cité en relief, et le chef que l'on incarne

Le village se visite désormais **en 3D**. Vous composez votre chef (tenue, carrure, cheveux,
barbe, parure), puis vous marchez dans la cité : parler aux habitants, regarder travailler la
forge et la carrière, entrer dans le temple, monter aux remparts et aux tours, vous tenir au
milieu d'un assaut. Le chef **ne combat pas**. Le moteur est écrit pour ce jeu, en WebGL 2, sans
moteur 3D tout fait ni image : formes, matières et mouvements sortent du code. Seul emprunt, meshoptimizer, qui allège les modèles vus de loin.

De gauche à droite : la carte 2D, la première 3D, la version actuelle.

![Carte 2D, première 3D, version actuelle : cité complète, début de partie, hiver](docs/3d-avant-apres.jpg)

**Quatre niveaux refaits pour chaque élément.** En haut la 2D, dessous la 3D, du niveau 1 au niveau 4.

![Porte, agora, temple et maisons, niveaux 1 à 4, en 2D puis en 3D](docs/3d-niveaux-ville.jpg)

<details><summary>Forge, carrière, port et ferme</summary>

![Forge, carrière, port et ferme, niveaux 1 à 4, en 2D puis en 3D](docs/3d-niveaux-metiers.jpg)

</details>

**Puis tout repassé, à hauteur d'homme.** Murailles, porte, agora, temple, maisons, caserne, redoute,
forge, carrière, scierie, port et ferme ont été repris aux quatre niveaux, sans changer leur plan : du
chaume en gerbes, des tuiles une à une, des enduits qui laissent voir la brique, des frontons sculptés,
des outils près de ceux qui s'en servent. Les rues ont leurs pavés, leurs bordures, leurs étals et leurs
lavoirs ; la voie d'approche, ses lavandes et ses coquelicots ; l'horizon, ses champs, sa rivière et ses
hameaux. Les expéditions ont reçu les mêmes matières. Chaque bâtiment a été photographié avant et après,
sous le même angle et à la même heure, à chacun de ses niveaux.

![Avant et après, à hauteur d'homme : temple, caserne, forge, port et porte](docs/3d-peaufinage.jpg)

![Création du chef, agora, forge, sommet d'une tour](docs/3d-chef.jpg)

**Une ville qui vit.** Elle se densifie avec la moyenne des niveaux, du hameau à la capitale, et
ses enduits s'écaillent de moins en moins. Artisans et paysans font de vrais gestes, les
chantiers montent par étapes, les murs gardent les traces des assauts. Chiens, chats, poules et
pigeons habitent les rues ; saisons, météo et heure changent la lumière.

**Des batailles au sol.** Les combattants contournent les bâtiments et n'entrent que par la
brèche ou la porte. La mêlée se forme en croissant autour de la brèche, et les vainqueurs
acclament avant que le rapport ne s'affiche. Les expéditions se jouent aussi en relief : huit
types de places, quatre terrains.

![La brèche vue du quartier, assaut vu du ciel, marche sur un fort, approche d'un hameau](docs/3d-batailles.jpg)

**Les dieux, la casse, les défenses.** Zeus, Poséidon, Athéna et Arès apparaissent au-dessus du
front et agissent sur la pierre et les soldats. Un bâtiment touché se fissure, brûle, tombe en
ruine, puis se relève derrière un échafaudage. Acropole, bastion, galeries, poterne et citerne
sont de vrais ouvrages, où l'on entre et d'où l'on tire. Pendant l'assaut, la caméra peut suivre
seule l'action : bélier, brèche, héros ou simple soldat.

![Avant et après : les quatre dieux, un bâtiment touché, une brèche](docs/3d-dieux-degats.jpg)

**Une plaine vivante, une marche souple.** L'herbe pousse sous les pas du chef, plie sous les
rafales et s'écrase à son passage ; elle naît dans la carte graphique, sans rien stocker. Les
nuages sont des volumes que le soleil traverse, et leur ombre glisse sur la plaine. La cape
suit les gestes du chef : elle se lève quand il part, s'envole au sprint et reste en arrière au
virage. Il va au petit trot, sprinte sur demande, et la caméra le suit sans à-coup : sur le même parcours, son pire saut est divisé par dix. Une
manette se branche et fonctionne : le stick dose le pas.

![Avant et après : la plaine, le blé, la cape en course, le pied de la porte](docs/3d-herbe-ciel-cape.jpg)

Deux règles ont changé avec ce lot : en temps de paix, les édifices et le mur entamés se réparent
en deux minutes de jeu ; une ruine laissée par un dieu se déblaie, mais le niveau perdu l'est
pour de bon.

| Commande | Effet |
| --- | --- |
| **ZQSD**, flèches ou clic | trotter ; un double-clic ou un long trajet se fait au sprint |
| **Maj** / **Espace** | sprinter / sauter |
| **E** | parler, monter, agir sur un lieu |
| **B**, ou le bouton « Ordres » | donner un ordre : bâtir, améliorer, embaucher ; la caméra va voir le chantier |
| **R** | bâtir ou améliorer le bâtiment devant lequel on se tient |
| **Échap** | passer à la vue du ciel |
| **G**, ou la mini-carte | aller à un lieu |
| **A** / **E**, **C** (vue du ciel) | pivoter / recentrer la cité |
| **V** / **B** / **F** (assaut) | suivre l'action / point de vue suivant / front le plus menacé |
| **5** à **8** (assaut) | Zeus, Poséidon, Athéna, Arès |
| **Manette** | sticks : marcher et regarder ; gâchette ou épaule droite : courir ; boutons bas, gauche, haut : sauter, agir, aller à un lieu |
| **I** | mesurer la fluidité et exporter le journal de la partie |
| **Carte 2D** | revenir à la carte d'origine, qui sert aussi de repli sans WebGL 2 |

**Défauts trouvés en regardant les images, puis corrigés** : forêt dépouillée vue du ciel, cape
percée par le bras, combattants dans les murs, passants qui flottaient, herbe à l'aspect de cuir,
arbre au milieu d'une rue, porte ouverte en plein assaut, ouvrages terminés avant l'heure. Puis :
dégâts invisibles sur les bâtiments, trois dieux sur quatre sans image, message d'événement posé
sur un combat, image figée jusqu'à 3 s à l'ouverture et 0,5 s à chaque chantier fini (0,2 s au
plus désormais). Enfin : lauriers blancs comme du corail sous la neige, blé qui blanchissait à
contre-jour, sauge haute comme un homme, chef posté face à une maison au lieu de la brèche, image
figée une demi-seconde au premier assaut.

**Au téléphone**, le jeu se joue couché : tenu debout, il propose de basculer en paysage et en plein
écran (sur iPhone, il faut tourner l'appareil soi-même). L'écran appartient à la cité : **une seule
barre** en haut (réserves, habitants, ce qui presse, temps, Menu), **un volet à la fois**, toujours à
droite, le même menu « Ordres » que sur ordinateur, et les ordres d'assaut en une rangée sous les pouces. **La caméra tient au doigt** : le point
de la plaine qu'on touche reste dessous pendant qu'on le déplace (0 pixel d'écart mesuré), deux doigts
approchent, tournent et penchent autour de ce qu'ils tiennent, et la vue file un peu quand on lâche.
Dans la peau du chef, un stick naît sous le pouce gauche, « Sauter » et l'action du moment sont sous le
droit. La leçon de Zeus se suit au doigt : sa carte se pose à côté de ce qu'elle montre et se réduit à
l'ordre à suivre quand un panneau s'ouvre. Le jeu s'installe sur l'écran d'accueil et se rouvre sans
réseau. L'image vise les vrais pixels de l'écran : la première fois, le jeu **mesure le téléphone** derrière le
rideau d'ouverture, prend la plus belle image qu'il tienne, et s'en souvient. Le menu permet d'imposer une qualité et affiche la cadence mesurée. Ouvrir la fiche d'un
bâtiment en approche la caméra ; la refermer rend la cité entière.

**Le premier journal d'un vrai téléphone** (Galaxy S25 Ultra, décembre 2026) a montré le défaut : 34 images
par seconde en moyenne vu du ciel, 52 derrière le chef, et une finesse que le jeu avait baissée seul
jusqu'à la plus basse. Chaque image envoyait 4,9 millions de triangles, bien plus que de pixels. Depuis :

- **un modèle de loin** pour chaque ouvrage, chaque arbre et le sol, taillé dans les secondes qui suivent l'ouverture et choisi quand
  ses détails sont plus petits que deux pixels (`allege.ts`) : de près, rien ne change ;
- **une carte des feux** : un pixel n'interroge plus les vingt-quatre foyers du village, seulement ceux
  qui l'atteignent (`lueurs.ts`) ;
- **une finesse par vue** : le ciel ne dicte plus la sienne au chef, et chaque vue repart de celle
  qu'elle tenait à la visite précédente (`dosage.ts`).

Sur une puce Intel UHD, qui sert ici de téléphone lent, à finesse égale (858 × 348, puis 1326 × 537),
l'image passe de 151 à 63 ms du ciel et de 141 à 91 ms derrière le chef.

**Le deuxième journal du même téléphone** (24 décembre 2026) a montré que le réglage automatique se trompait :
dix-neuf changements de qualité en deux minutes, un à-coup de 100 à 283 ms à chacun, et une image tombée au plus
bas sur une puce qui n'y était pour rien. Un téléphone ne dit pas le temps de sa carte graphique ; le jeu
tâtonnait donc en pleine partie, et la lenteur des dix premières secondes, où il taillait ses modèles de loin, le
trompait. Depuis :

- **une mesure à l'ouverture** (`dosage.ts`) : quelques images dessinées coup sur coup derrière le rideau, à
  plusieurs finesses, chaque vue pour elle-même. En jeu, la finesse ne baisse que si les images manquent vraiment
  leur tour, et ne dépasse jamais ce qui a été mesuré ;
- **les modèles de loin se taillent sur un fil à part** (`tailleur.ts`) : 100 ms prises au jeu au lieu de 980 ;
- **ce qui est plein se dessine sans test de trou** (`morceaux.ts`), et chaque maison, chaque passant, chaque
  carré d'herbe est choisi à sa propre distance : 2,65 millions de triangles deviennent 2,03 derrière le chef, et
  2,32 deviennent 1,13 dans les ombres ;
- **une saison qui tourne ou un chantier qui s'achève** se posent par petits bouts, 5 ms par image et 30 au pire sur le PC, là où le
  téléphone restait figé 340 à 390 ms ;
- **le chef marche avant d'être dessiné** : il l'était avec une image de retard sur sa caméra, et tremblait de
  6,6 pixels dès que la cadence hésitait ; il en reste 0,09 ;
- **les passants laissent voir le chef** (`egards.ts`) : ils s'arrêtaient à un pas de lui tant qu'il était là, et
  finissaient par former un mur dans son dos. Ils le saluent un instant, le contournent et repartent ; celui à qui
  l'on peut parler attend un peu plus. Au téléphone, un ordre impossible ne s'affiche plus devant lui.

**Le troisième journal** (24 décembre 2026, après-midi) donne enfin le coût de chaque finesse, et la réponse : le
téléphone n'y était pour rien, **c'est l'image qui coûtait trop cher**. À la finesse moyenne, elle prenait 23 à
24 ms à la puce, pour 16,7 disponibles à soixante images par seconde. Presque sans pixels, elle en prenait encore
5 à 8 : de la géométrie et des ombres. Le jeu restait donc au plus bas, à soixante images par seconde. Depuis :

- **le sol se peint une fois** (`peau.ts`) : herbe, terre, chemins et neige se calculaient à chaque pixel et à
  chaque image ; ils se gardent maintenant par carreaux, et l'image n'a plus qu'à les éclairer ;
- **les ombres se gardent** tant qu'elles couvrent la vue, et se lisent en quatre points au lieu de neuf à la finesse
  moyenne ;
- **trois programmes pour les murs** au lieu d'un : ce qui est loin ne calcule plus le grain de sa pierre ;
- **les modèles de loin** viennent plus tôt, sauf pour le chaume, dont ils tachaient le toit ;
- **un chantier qui s'achève** : l'image la plus longue passe de 135 à 67 ms pour la forge, processeur bridé quatre
  fois. L'apprenti livre l'édifice déjà trié (`relais.ts`), et semer le pré ne relit plus toutes les routes à chaque
  fleur (`voirie.ts`).

Mesuré sur la puce Intel UHD, au niveau 3, de jour, en 1560 × 656 :

| Vue | Avant | Après |
| --- | --- | --- |
| Du ciel | 172 ms | 80 ms |
| La place | 128 ms | 84 ms |
| La porte | 132 ms | 80 ms |
| L'entrée | 134 ms | 84 ms |
| Le chemin | 155 ms | 81 ms |

Le journal suivant l'a confirmé en partie : l'image de référence y passe de 24 à 15,4 ms, et le téléphone tient
soixante images par seconde à la finesse moyenne au lieu de la plus basse. Il ne garde pas tous ses points pour autant :
85 % de la largeur et de la hauteur derrière le chef, 70 % vu du ciel.

**Cette même version a cassé le jeu au téléphone**, et les essais sur ordinateur ne l'avaient pas vu :

- **le sol était noir sur les trois quarts de la carte.** Une carte de téléphone compte sur 16 bits là où un
  ordinateur compte sur 32, et le numéro des carreaux du sol débordait. Tous les programmes demandent maintenant
  32 bits, et un test y veille ;
- **la 3D s'arrêtait en descendant vers le chef**, dans une partie rouverte. Une ombre calculée pour la vue du ciel
  était reprise pour la vue au sol, qui en attendait une autre. Cela n'arrivait qu'aux finesses du téléphone ;
- si la 3D s'arrête malgré tout, elle se rouvre seule, deux fois par minute au plus ; ensuite, un bouton le fait ;
- **des éclats noirs** bordaient la plaine : les terrains simplifiés gardent désormais leur bord.

**Le journal d'après** (24 décembre 2026, 17 h 42, onze minutes de jeu) est sans erreur ni arrêt de la 3D, mais l'image s'y
figeait encore. Le PC, sans frein, met le même temps que le téléphone sur ces calculs, ce qui a permis de les retrouver :

| Moment | Ce qui bloquait | Image la plus longue, avant | Après |
| --- | --- | --- | --- |
| Le chantier du rempart | la palissade refaite entière à chaque pieu, trente fois | 261 ms | 26 ms |
| La caserne s'achève | le sol de la cité repeint sur le fil de l'image | 207 ms | 26 ms |
| Le temple s'achève | le même sol | 200 ms | 23 ms |
| Une expédition s'ouvre | le sol ennemi peint avec cinq cents flous séparés | 4,5 s | 0,23 s |

- **la palissade arrive entière**, rangée pieu après pieu (`morceaux.ts`) : on n'en montre que ce qui est planté ;
- **l'apprenti peint aussi le sol** (`peintre.ts`, `fresque.ts`) et taille la muraille ennemie, à l'écart de l'image ;
- **le sol ennemi groupe ses flous** : 0,2 s au lieu de 3,7, pour la même peinture à 0,2 point près sur 255 ;
- **un tiers de calcul en moins à chaque image** (3,65 à 2,42 ms vu du ciel) : la liste de ce qui se dessine se fait
  une fois par image et non une fois par passe.

La cadence baissait aussi après sept minutes, de 60 à 50 images par seconde. On avait d'abord soupçonné l'échauffement du
téléphone ; tout indique maintenant que c'était la pluie.

**Le journal du soir** (24 décembre 2026, 18 h 55, douze minutes de jeu) confirme les corrections sur le téléphone : 18 à-coups
au lieu de 73, plus aucun arrêt au-dessus de 200 ms, 166 ms au pire au lieu de 4,7 s. Il montre aussi deux chutes, de 60 à
45 images par seconde, séparées de quatre minutes de jeu exactement : la durée d'un temps qu'il fait. Le journal ne notait
pas encore la météo, mais la mesure sur une puce Intel ne laisse guère de doute :

| Une image, en ms | Temps sec | Sous la pluie, avant | Après |
| --- | --- | --- | --- |
| Vue du ciel | 70 | 122 | 79 |
| Derrière le chef | 87 | 125 | 95 |

- **la pluie ne calcule plus que ce qui se voit** : les ronds dans les flaques de près seulement, le reflet des murs là où
  une flaque brille assez, et les feux du voisinage au lieu de tous (`shaders.ts`, `mouillure`) ;
- **la première goutte tombe derrière le rideau** : elle faisait repeindre tout le sol sous les yeux du joueur, un arrêt de
  0,6 s sur la puce Intel, 0,06 s désormais ;
- **la finesse revient en une vingtaine de secondes** quand la pluie ou la bataille cesse, au lieu de trois minutes ;
- **les panneaux défilent sans accroc** au téléphone (de 30 à plus de 130 images par seconde sur la puce Intel) : la cité
  qu'ils cachent ne se redessine qu'une image sur dix, et les vignettes figées ne se réveillent plus ;
- **les pans de mur touchés pendant un assaut** se bâtissent sur un autre fil, et l'agora se dalle par poignées de pierres ;
- **le journal dit le temps qu'il fait**, et quand le jeu quitte l'écran ou y revient.

![À gauche, la finesse où le jeu restait sur le téléphone ; à droite, celle qu'il devrait tenir](docs/telephone-finesse.jpg)

**La pleine qualité au téléphone** (25 décembre 2026). Sur un Galaxy S25 Ultra, le jeu restait en qualité « basse », et tombait en
« minimale » sous la pluie. Deux raisons, une fois la pluie corrigée :

- **la mesure du départ était pessimiste** : prise sur une puce encore endormie, toutes les ombres refaites à chaque image, elle
  servait ensuite de plafond pour toujours. Elle a changé de méthode depuis (plus bas), et ce n'est plus qu'un point
  de départ : après douze secondes à l'aise, le jeu essaie un cran plus beau, juge en deux secondes, et retient ce qui tient
  (`dosage.ts`) ;
- **une image coûtait trop cher**. Mesuré sur la puce Intel UHD d'un PC portable, au niveau 3, en 1560 × 720, caméra en marche :

| Une image, en ms | Avant | Après |
| --- | --- | --- |
| « Basse », derrière le chef | 89 | 59 |
| « Basse », du ciel | 86 | 66 |
| « Haute », derrière le chef | 121 | 79 |
| « Haute », du ciel | 108 | 84 |

Ce qui a changé, sans différence visible sur les photos avant et après :

- **les modèles de loin sont taillés par [meshoptimizer](https://github.com/zeux/meshoptimizer)** (licence MIT), qui garde les
  silhouettes avec moins de triangles que l'ancienne méthode (`simplifie.ts`) ;
- **chaque brin d'herbe se calcule une fois**, puis se relit ; la teinte du pré se peint une fois pour tous (`gazon.ts`) ;
- **les ombres** lisent huit octets par sommet au lieu de trente-deux, se peignent une carte à la fois, et seulement là où elles se
  verront : l'image la plus lourde à pied porte 188 000 triangles d'ombre au lieu de 342 000 au calme, 256 000 au lieu de 751 000
  pendant un assaut (`flux.ts`, `tour.ts`, `champ.ts`, `carreaux.ts`) ;
- **à pied, ce qu'un mur cache ne part plus à la carte** : un cinquième des triangles en moins (`pleins.ts`, `masque.ts`) ;
- **chaque matière a son programme** : le pavé, les gens, la mer, la douve et le fleuve ne paient plus le calcul des autres ;
- **l'image calculée en plus petit s'agrandit en suivant ses arêtes**, au lieu d'être étirée (`agrandir.ts`).

L'ouverture prend le temps qu'il faut : le rideau attend que les modèles de loin soient prêts, et une jauge dit où l'on en est
(`ouverture.ts`). La mesure de la carte n'a lieu qu'à la première visite. **L'effet sur le téléphone lui-même reste à mesurer.**

![La même place en « minimale », et en « haute »](docs/telephone-haute.jpg)

**Deux parties d'essai**, l'une au téléphone (748 × 330), l'autre à l'ordinateur, par des agents
qui pilotaient un vrai navigateur, ont ensuite relevé une trentaine de défauts. Les plus gênants :

- on n'y voyait plus **combien de soldats partent en expédition** : une classe de style au même nom avait
  emporté les compteurs hors de la fenêtre ;
- **un assaut éclatait sous la leçon de Zeus** et la bloquait : l'ennemi attend désormais qu'elle soit finie ;
- **une récompense de mission se perdait** quand l'entrepôt était plein, dès la première : elle entre
  entière. Un butin, lui, reste borné par l'entrepôt, et le compte rendu dit ce qui n'a pas trouvé de place ;
- **après une défaite, les ouvriers perdaient leur poste** : ils le gardent pendant que l'édifice se relève ;
- en siège sans fin, la bannière de la vague couvrait les boutons de la bataille, et ×8 n'accélérait pas son
  compte à rebours ;
- les objectifs de « La Chute » s'écrasaient dans une colonne de 75 pixels.

Le geste « retour » d'Android referme ce qui est ouvert au lieu de quitter le jeu ; au clavier, Échap ferme aussi
les fiches et Tab reste dans la fenêtre ouverte ; la caméra descendue sur un chantier remonte quand on
referme la fiche.

![Le téléphone, avant et après : remparts, assaut, brèche et fin d'expédition](docs/telephone.jpg)

**Voir la bataille, au téléphone.** Trois tuiles tiennent le bord gauche, une par front : les deux camps y
bougent en direct de part et d'autre du mur, avec leur nombre et ce qui reste du pan. Toucher une tuile mène la
caméra au plus près de ce front ; « Suivi automatique » passe seul de l'un à l'autre. Les ordres se replient en
une pastille, et l'image est rendue au combat.

**En expédition, le chef suit ses hommes** : il court derrière la colonne, se poste de trois quarts à quelques
pas de la mêlée la plus dense, là où ni mur ni maison ne la cache, passe la brèche avec elle, et ne la quitte
pas des yeux. Pousser le stick lui rend la main ; « Suivre » la reprend. Le suivi existe aussi depuis le ciel.

**Tout se lit d'un coup** : les 223 dilemmes, issues et arcs de héros tiennent sur un écran de 748 × 330 sans rien
faire défiler, de même que les actes de « La Chute » et le bilan d'une absence. Ce que l'on perd s'y lit en rouge,
ce que l'on gagne en vert, avec le dessin de la ressource.

**Rien n'est écrit sur l'image** : ni nom, ni icône. L'édifice que l'on touche, et lui seul, est cerné d'un
filet clair bordé de sa couleur, celle du plan, le temps que sa fiche ou son dialogue reste ouvert. Le bouton « Lieux » et le plan
donnent les noms à qui les cherche.

**Le chef ne colle plus aux murs.** Un enregistrement d'écran fait sur le téléphone montrait soixante images par
seconde, sans une de perdue, et pourtant une marche saccadée : elle l'était par elle-même.

- contre un mur de biais ou une hutte ronde, il s'arrêtait à la première case qui dépassait. Il suit maintenant
  la vraie pente de l'obstacle, ralentit à l'approche et se tourne vers où il va. Sur quatre cents trajets tirés
  au hasard dans la cité, le temps passé à l'arrêt tombe de 8,9 à 3,3 % au début du jeu, de 19,6 à 9,3 % au
  niveau 3 ;
- au pied des escaliers du rempart, il était déplacé de 0,5 à 1,3 m en une image ; à la porte, de 27 cm ;
- la vue suit le pouce par un ressort : sa vitesse varie quatre fois moins d'une image à l'autre pour le même
  geste, et elle finit son mouvement quand le doigt se lève, au lieu de s'arrêter net ;
- la caméra passe derrière qui court de côté même si le stick penche un peu vers le bas : elle s'arrêtait
  jusque-là d'un coup en passant l'horizontale.

![Un dilemme, le bilan d'une absence, la forge que l'on touche et son contour, trois fronts suivis en direct, et le chef devant un fort puis dans la mêlée](docs/telephone-batailles.jpg)

**Des gens, et non des figurines** (25 décembre 2026). La plus belle finesse montrait mieux les décors que ceux qui les
habitent : le chef avait un contour en escalier, et les soldats d'un camp se ressemblaient tous.

- **La netteté.** Quand l'image se calcule en plus petit, elle se recompose sur plusieurs instants ; ce qui bouge y perdait ses
  contours. Le chef est maintenant suivi par son propre mouvement et repassé à la taille de l'écran, comme les gens proches ; son
  modèle se choisit à la finesse de l'écran et non à celle du calcul (`accumuler.ts`, `mouvement.ts`). Un mur qui s'efface devant
  lui le fait franchement, sans trame. Le galon d'or de sa cape ne coule plus dans le rouge sur le modèle allégé.
- **Des visages et des corps** : paupières, nez, lèvres, oreilles, barbes et cheveux brin à brin, une peau que la lumière
  traverse un peu, des muscles qui se lisent à cinq pas (`personnages.ts`).
- **Chacun le sien** : un numéro par homme, tiré une fois, donne sa carrure, son teint, son poil, l'usure de son étoffe
  (`individus.ts`). Il voyage dans la couleur de l'exemplaire : ni modèle ni dessin de plus.
- **Chacun ses armes** : deux tenues par métier, neuf emblèmes de bouclier, trois cimiers (`armurerie.ts`). Un homme garde les
  siennes du rang à la mêlée, et son bouclier tombe avec son emblème.
- **Des étoffes qui tombent** : plis taillés dans le modèle, tunique qui bouffe sur la ceinture, frises tissées case par case,
  cuir gercé, bronze martelé.

Ce que cela coûte : sur la puce Intel UHD d'un PC portable, au format du téléphone, une image passe d'environ 50 à 53 ms, sur
l'agora comme pendant un assaut ; sur ce même PC, avec sa carte par défaut, la première ouverture passe de 14,5 à 15,0 s (moyenne
de trois relevés, qui varient de près d'une seconde). Les huit métiers de guerre
pèsent 2,7 % de plus de près, et moins qu'avant au loin. **Rien de cela n'est encore mesuré sur le téléphone.** Restent
simples : les mains vues de tout près, le bas des manteaux de dos, et un chef au nom féminin garde un corps d'homme.

![Les mêmes hommes, avant à gauche, après à droite](docs/3d-gens.jpg)

**Limites connues** : dans un navigateur vierge, la vue s'ouvre en 9 s environ, dont 1,5 s d'image figée
au tout début ; c'est environ une seconde de plus qu'avant le peaufinage. Sur le PC de développement (RTX 5060
portable), la carte graphique calcule une image en 6,4 à 11,4 ms selon la vue en 1600 × 900. En
1920 × 1080, le jeu tient 72 images par seconde, assaut compris, avec quelques images de 35 à 100 ms
pendant la bataille ; la finesse baisse d'elle-même
si la carte peine, puis remonte après un temps de calme ; au palier le plus sobre, l'herbe disparaît. Rien n'a été
essayé sur un poste modeste ni avec une manette réelle (seulement simulée). Quand le
suivi saute d'un front à l'autre, un toit peut traverser l'image une seconde ou deux. Soldats et
habitants se croisent parfois devant une porte, et les gravats d'une brèche disparaissent d'un coup
quand Poséidon la referme. Les duels n'ont pas de scène de bataille. Piste à creuser : faire progresser le chef, et le laisser combattre.

### Quatre saisons et un ciel qui change tout

Quatre journées de jeu par saison. Le **printemps** fait lever les blés, l'**été** durcit la
terre et ouvre la mer, l'**automne** remplit les greniers, l'**hiver ferme la mer** - port au
tiers, places d'outre-mer hors d'atteinte, sauf si Poséidon vous a accordé sa grâce. Par-dessus,
une météo qui tourne : la **pluie** détend les cordes d'arc, la **brume** rogne la portée des
tours, l'**orage** rend la foudre plus lourde, la **neige** met les colonnes au pas. Rien de
tout cela n'est qu'un chiffre : le feuillage roussit puis tombe, les congères s'installent.

![L'hiver sur la Troade](docs/saisons.jpg)

### Des assauts joués sous vos yeux, et des ordres à donner

Des bandes armées attaquent régulièrement, et les éclaireurs annoncent **la composition de la
vague, la récompense promise, et parfois le nom du champion qui la mène** - l'un des huit héros
de la matière troyenne, précisément ceux qu'on peut recruter, avec sa manœuvre annoncée à
l'avance et son décompte. La vague se scinde entre **plusieurs fronts** : chaque pan a ses
propres points de structure et **peut céder seul**.

Et l'on ne regarde pas : on commande. Trois **postures de ligne** (tenir, mur de boucliers,
charger), deux **façons de tirer** (tendu, en cloche), un **pan assignable par type d'unité**
et **par héros nommément**. Le tout se règle **en temps de paix** dans un plan de défense
permanent, que chaque bataille adopte à son ouverture. Le **moral** compte : sous un seuil,
les hommes rompent un par un plutôt que de fondre jusqu'au dernier - et un héros debout
abaisse fortement ce seuil.

Une fois le mur percé, il reste de quoi se battre : cinq **ouvrages intérieurs** attestés dans
les citadelles de l'âge du bronze (muraille d'acropole, bastion de la porte, galeries de
Tirynthe, poterne, citerne taillée dans le roc) et **la Redoute** - une plateforme à scorpions
muette tant que l'enceinte tient, qui ouvre le feu à la brèche sur ce qui est *entré*.

![Un assaut sur trois fronts](docs/bataille.jpg)

**Des combats que l'on suit d'homme en homme** (25 décembre 2026).

- **Le chef prend son poste.** À l'alerte, il monte sur la tour, au-dessus de la porte - la cité n'en a qu'une -, et la vue
  regarde le front par-dessus son épaule. Elle suit la bataille à la brèche, puis dans les rues. Menu, « Pendant un assaut » :
  « Sur la muraille » (d'office) ou « Vue du ciel » (`vigie.ts`) ;
- **chacun a sa jauge** : bleue pour les vôtres, rouge pour l'ennemi. Elle suit le coup que l'on voit, pas le calcul qui le
  précède. Menu, « Jauges » : toutes, blessés seulement, aucune (`barres.ts`, `vies.ts`) ;
- **on frappe ce que l'on touche** : chaque assaillant a sa place au contact, au pied du mur ou autour de la maison, et rien ne
  perd de vie avant que quelqu'un y soit. Le coup part, porte, repousse ; la flèche vole de l'archer à sa cible ; un quart des
  coups portés à un édifice sont des torches lancées ;
- **un mur debout sépare vraiment** : on ne se bat plus à travers la pierre, et la charge se serre pour passer la poterne ;
- **les édifices tombent en cinq états** : intact, fendu, éventré, en feu, ruine. Les blocs se détachent, le toit éclate, les murs
  s'abattent, et le butin reste au sol (`expedition/demolition.ts`, `cite/blocs.ts`, `flammes.ts`, `eclats.ts`).

Les règles ayant changé, l'équilibre a un peu bougé : au banc d'essai, vos chances de victoire montent en moyenne de 0,2 à 2,6
points, mais des parties serrées basculent franchement, dans un sens ou dans l'autre (`equilibre.test.ts`). Un rapport de duel établi
avant cette version peut être refusé après.

![Le poste du chef, la mêlée, et la chute d'un hameau](docs/combats.jpg)

**Une image nette, même en « minimale ».** Quatre changements dans la façon de peindre, pour le téléphone :

- **les ombres ne sautent plus.** Une recopie d'ombres écrivait dans la mauvaise carte : le défaut du pilote
  [signalé chez Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1505508) sur d'autres puces de la même famille. Le journal du
  téléphone l'a confirmé le jour même : la recopie y écrit bien dans la première couche. Le jeu ne recopie plus rien de cette façon ;
  une épreuve au lancement vérifie ses cartes d'ombre (`epreuve.ts`) ;
- **l'image s'affine en s'accumulant** : chaque image n'en calcule qu'une part, décalée d'une fraction de point, et la précédente
  complète, y compris quand la caméra marche (`accumuler.ts`) ;
- **les gens en mouvement ne bavent pas** : l'image sait d'où vient chacun (`mouvement.ts`), et les plus proches se repeignent à la
  finesse de l'écran ;
- **la posture se calcule une fois par homme**, et non plus à chacun de ses quatre mille sommets, dans l'image, son ombre et la passe
  nette (`postures.ts`) : sur la puce Intel, une image de mêlée à 56 hommes passe de 56 à 50 ms, sans différence visible, et
  l'ouverture du jeu reste à son niveau d'avant.

**Demander à l'écran, pas au chronomètre.** Le même journal montrait une mesure de départ qui se contredisait : sur la même image,
9,3 ms, puis 16,8 quelques secondes plus tard, parce qu'une puce de téléphone change de régime sans cesse. Et l'échelon à qui l'on prêtait
vingt millisecondes tenait en jeu ses soixante images par seconde. D'où :

- **une épreuve au rythme de l'écran** : à chaque échelon, quarante images derrière le rideau, et une seule question, en manque-t-il ?
  Un raté s'éprouve deux fois, et l'on garde le plus bel échelon qui tient (`dosage.ts`) ;
- **le palier suivant se prépare d'avance** : tenter mieux en pleine partie arrêtait l'image un tiers de seconde, la première fois ; et
  pendant un combat, on ne tente plus rien ;
- **deux fois moins d'ordres à la carte**, de 3 190 à 1 610 par image au niveau 4 : ce qu'elle sait déjà ne se redit plus
  (`redites.ts`), et les postures partent d'un seul envoi. Sur PC, le processus graphique du navigateur y gagne 10 % ; au téléphone,
  cela reste à mesurer ;
- **le journal pèse l'image** : ce que chaque couche coûte sur cette puce-là, entre deux images témoins ;
- **les ruines d'une expédition se taillent enfin à côté** : un tirage au sort caché dans leur colis le faisait refuser par le
  navigateur, et le jeu retaillait tout lui-même en pleine bataille.

**Ce qui tient deux secondes, et ce qui tient une bataille.** Une heure plus tard, le journal suivant : l'épreuve avait retenu le plus beau
réglage, et l'expédition tombait à trente images par seconde, puis à dix-huit. Une puce de téléphone sait tout faire en pointe ; en régime, avec le
jeu à côté et la mêlée par-dessus, la même image lui coûte près du double. Pire, le jeu descendait, ne gagnait rien parce que la bataille
s'alourdissait en même temps, en concluait que l'image n'y était pour rien, remontait au plus beau et se bouchait les oreilles une minute et demie. D'où :

- **on part avec de la réserve** : l'épreuve dit la pointe, on démarre à ce qui coûte 1,75 fois moins, et c'est la partie qui dit le reste ;
- **on descend droit là où cela tient**, en deux secondes au lieu de quatre par marche ; et si l'on remonte faute d'y gagner, on vérifie ;
- **ce qui a tenu en jeu se retient**, en moins bien comme en mieux ; une bataille restée calme fait partir la suivante un cran plus haut ;
- **changer de finesse n'arrête plus l'image** : cent à deux cent quatre-vingts millisecondes au téléphone, le temps de refaire cent cinquante
  mégaoctets de toiles. Celles du dessus et du dessous sont prêtes derrière le rideau, et l'image accumulée ne se perd plus. Sur la puce Intel,
  le surcoût passe de 24 à 44 ms à 2 à 8 ;
- au plus beau palier, l'ombre proche se refait trente fois par seconde et non soixante, et les hommes repeints net tiennent moins de place.

`dosage-tel.test.ts` rejoue ce journal : une puce qui coûte 12 ms en pointe et de 25 à 32 en bataille. L'effet sur le vrai téléphone reste à lire
dans son prochain journal, qui dit maintenant pourquoi la qualité change.

Des photos de [Poly Haven](https://polyhaven.com/license) (CC0) ont été essayées à la place des matières peintes par le jeu : à cette
distance, la pierre devient un fouillis, l'enduit et le bois ne changent presque pas, et les six matières pèsent une quinzaine de mégaoctets à
télécharger, contre zéro. Non retenu.

### Chaque habitant a un nom, un métier, un âge - et une famille

Un villageois naît paysan, bûcheron, tailleur de pierre, forgeron, prêtre ou docker. **À son
métier il rend pleinement ; ailleurs, 55 %.** Personne ne prend son poste tout seul : c'est
votre décision à chaque chantier livré, et un atelier laissé vide plante un écriteau rouge sur
la carte.

Une journée de jeu vaut **deux ans de vie**. Les habitants vieillissent (un enfant aide sans
remplacer et ne porte pas les armes, un ancien rend moins et finit par mourir), **font foyer**
entre maisons différentes, et un enfant né dans un foyer **apprend le métier d'un de ses
parents**. Marier son forgeron, c'est se donner des forgerons ; le laisser mourir célibataire,
c'est perdre la forge avec lui. Mais un village décimé ne se retrouve plus aux mains des enfants :
les naissances cessent au quart de la population, et au-delà d'un tiers les aînés prennent l'âge
d'homme.

Et le même arbitrage vaut pour l'armée : **un soldat est un villageois en moins** - il quitte
l'atelier, ne produit plus et mange le double.

### Un chef qui vieillit, qui meurt, et qu'on remplace

Vous n'êtes plus une abstraction. Votre chef porte un nom, une maison, un âge, et **deux traits
parmi douze** qui changent le jeu - bâtisseur, homme de guerre, fils de la terre, impie, aimé
du peuple, main dure, pillard, prodigue… Aucun n'est un cadeau : chacun donne d'un côté et
retire de l'autre.

Il vieillit sur la même horloge que ses sujets, et il meurt. Le trône devient alors **vacant** -
il n'intronise personne à votre place. On choisit un héritier parmi les adultes des maisons du
village, chacun avec ses propres traits, affichés avant le choix. Et couronner quelqu'un le
**retire du village** : vous perdez un bras, et son métier avec lui. C'est l'arbitrage.

Le fondateur, lui, n'a aucun trait : il est la mesure plate, et le tempérament entre dans la
dynastie à la première succession.

### Huit héros - qu'on nourrit, qu'on perd

Ils ne s'achètent pas : ils viennent quand la cité en est digne. Hector veut des remparts de
niveau 3 et Zeus en grâce ; Ulysse un port et la confiance d'Athéna ; Achille du sang déjà
versé. Chacun apporte un **passif permanent** et une **capacité** à invoquer en bataille, gagne
des niveaux en combattant - et **mange chaque minute**. Trois rappels d'entretien sans réponse,
et il reprend la route.

Ce sont de vrais habitants : on les voit **arpenter la place du village**, chacun à ses couleurs
et sous son nom, et ils **descendent se battre** au premier rang. Un héros mis à terre n'est pas
rayé de l'effectif - il est blessé, et sa capacité reste indisponible le temps qu'il se relève.
Seul son arc peut le tuer.

Surtout, chacun traverse un **arc à embranchements** dont certaines branches ne se rejouent pas :
Achille peut mourir sous la flèche de Pâris, ou survivre inutile ; Hector peut sortir affronter
son destin, ou obéir et ne plus jamais grandir. **Les héros doivent pouvoir mourir** - c'est ce
qui rend leur présence tendue plutôt que confortable.

| La maisonnée héroïque              | Un choix sans retour                  |
| ------------------------------------- | ------------------------------------- |
| ![Panneau des héros](docs/heros.png) | ![L'arc d'Hector](docs/heros-arc.png) |

### Piller, secourir… ou assiéger

Huit places fortes de la Troade, chacune avec son **décor peint** et ses **ouvrages à abattre** -
tente du chef, entrepôt, donjon, corps de garde - dont un **cœur** dont la chute décide du raid.
Trois façons d'y marcher :

- **Piller** - butin élevé, mais Zeus Xenios n'aime pas cela, la menace monte, et le village
  **s'en souvient** : sa garnison sera plus fournie à votre prochaine visite.
- **Secourir** - quand un village assiégé appelle à l'aide, vous avez quelques minutes pour
  trancher. Aucun butin, la possibilité d'y perdre des hommes pour rien - mais la faveur des
  dieux et une **alliance** : tribut régulier, et des renforts qui montent sur vos remparts et
  tombent avant vos hommes, reconnaissables à leur tunique vert olive.
- **Assiéger** - pas une bataille, une **durée**. On poste des hommes devant la place ; ils y
  restent, mangent votre grain chaque journée, s'usent. On coupe l'eau, on brûle les moissons,
  on mine le mur. La place s'affaiblit journée après journée et finit par **offrir sa
  reddition** - que l'on accepte, ou non. Et les hommes postés là ne défendent pas votre
  village : un assaut encaissé pendant ce temps se sent jusqu'au camp.

![L'assaut de la cité de Lesbos](docs/expedition.jpg)

La place tombe sous les yeux avant que l'on compte le butin : la fanfare et le compte rendu attendent la fin de la chute.

### Les Olympiens, alliés et juges - et ça se voit

- **Zeus** - la foudre s'abat sur les assaillants ; sa loi de l'hospitalité (*xenia*) punit qui
  ferme sa porte aux suppliants.
- **Poséidon** - ressoude les pierres de vos remparts, y compris les pans déjà à terre.
- **Athéna** - égide en bataille ; si elle vous fait confiance (relation ≥ 25), **elle murmure
  la vérité cachée des dilemmes**.
- **Arès** - fureur au combat, recrues accélérées ; capricieux et vindicatif.

La **ferveur** (−100 à +100) ne change pas que les chiffres : elle change la **mise en scène**.
L'élu de Zeus voit un éclair pourpre fendre le ciel ; celui d'Athéna, une égide à tête de
Gorgone ; celui d'Arès, une aura sanglante et des corbeaux. Et un dieu **offensé** produit un
visuel **pâle et avorté** - l'éclair n'atteint même pas le sol. La punition se voit avant de se
compter.

Quatre leviers, et ils ne se valent pas. Le **sacrifice** (50 mesures de grain) achète de la
relation. La relation se **dépense** dans un arbre de **douze grâces** permanentes, prises dans
l'ordre et jamais reprises. Les **oracles** vendent une réponse vraie à prix croissant - ils ne
mentent jamais et ne facturent jamais du vide. Et l'**hécatombe** engage la saison entière :
cent bêtes, une seule fois par saison, et l'on choisit lequel des quatre rites - la trêve du
roi, les taureaux jetés à la mer, le péplos de la déesse, le sang sur l'autel. La question n'est
pas « est-ce que je sacrifie » mais **quelle saison je décide d'être**.

Un dieu bafoué, lui, envoie ses propres calamités, à un rythme qui se resserre avec l'offense -
la foudre et les serments rompus, le séisme et la mer fermée, l'adresse retirée aux artisans, la
panique soufflée dans les rangs. Toujours réparable dans le même battement par un sacrifice.

![Le panthéon](docs/pantheon.png)

### Des dilemmes moraux à conséquences

Quarante-et-un dilemmes à **issues multiples**, tirées à l'ouverture : des réfugiés qui implorent
l'asile (sincères… ou pillards infiltrés), Zeus déguisé en mendiant, un cheval de bois abandonné
devant vos portes (*« Je crains les Grecs, même porteurs de présents ! »*), l'émissaire d'Hector
qui réclame des lances… Certaines issues sont **différées** : les traîtres frappent à la nuit
tombée. Le murmure d'Athéna lit l'issue **déjà tirée** : il ne peut structurellement pas mentir.

![Un dilemme](docs/evenement.png)

### Un comptoir vivant, des convois, et une flotte

Le port n'est plus un distributeur. Les **cours** des marchandises dérivent vers ce que le monde
impose - la sécheresse brûle les champs et le grain monte, l'hiver ferme la mer et renchérit
tout, un assaut encaissé fait réclamer de la pierre à toute la côte - **lentement et sans
tirage** : guetter un bon cours est une décision, et l'on peut se dire « je vends au prochain
relevé » et avoir raison.

Vendre au quai est sûr et médiocre. Charger une **caravane** pour une place forte, c'est le prix
plein majoré de la distance, contre du temps et un risque **calculé sur ce que ce village pense
de vous** - risque et gain figés au départ, parce qu'il serait déloyal de les recalculer au
retour. Les routes se ferment sur trois motifs nommés.

Et le port **bâtit des coques** : la pentécontère qui se bat, la nef de charge qui porte. Une
galère **escorte** un convoi et fait chuter son risque ; des cales permettent de **forcer le
détroit** en hiver et rapportent du butin. Le niveau du port plafonne la flotte, et la mer
**prend** des coques à chaque retour : ce n'est pas un achat unique.

### Découvertes, merveilles, éclaireurs

**Vingt-trois découvertes** de l'âge du bronze avec leurs prérequis - charrue à soc, corde
tressée, tour de potier, linéaire B, adduction d'eau - et **une seule recherche à la fois** :
lancer la charrue, c'est renoncer trois minutes au soufflet de forge. Les effets sont modestes et
permanents ; dix découvertes bien choisies disent quelle cité on a voulu.

Et **six merveilles**, dont **une seule se bâtira par partie** : c'est le choix qui définit un
règne, et il ne se reprend pas.

L'**espionnage** est le moyen payant et risqué d'en savoir plus sans Ulysse ni Cassandre : on
envoie un villageois - un bras de moins tant qu'il est dehors - ou l'on paie un homme de métier.
Le rapport est vrai ; s'il n'y a rien à voir, on ne facture rien.

### Une Troade qui se souvient

Chaque place forte tient sa **relation** (−100 à +100), et la région est petite : ce qu'on fait à
l'une, les sept autres l'apprennent. Un **présent** rachète une rancune. Un **pacte** s'achète à
qui vous voit déjà d'un bon œil. Un **mariage** coûte un habitant pour toujours mais scelle une
alliance que rien ne dénoue, au tribut doublé. Une alliance ordinaire, elle, se rompt si la
relation retombe - et un village hostile grossit la menace qui pèse sur vous.

### La fièvre, et le lazaret

La peste n'est pas un dilemme mais un **cycle**. Elle entre par une porte identifiable - un
convoi rentré de Troade, le charnier laissé devant la muraille après un assaut, le butin d'un
raid, l'entassement d'un village trop peuplé pour ses maisons - se propage selon des conditions
qu'on peut influencer, tue des habitants **nommés** (donc des métiers, donc des lignées), et
finit.

En face, le **lazaret** : des lits qu'on ouvre au temple, parce que les prêtres sont les
soignants. Un lit sauve un homme **et** retire un contagieux. Un fiévreux laissé debout ne rend
qu'un tiers à son poste et contamine ses voisins chaque journée : la maladie coûte donc avant de
tuer. Trois découvertes de médecine la ralentissent.

### Fonder une colonie

Un second foyer outre-mer, qui n'est **pas** un second village jouable - ce serait doubler le
jeu. Elle se gère par arbitrages rares : à quoi elle se consacre, ce qu'elle envoie, comment on
la défend quand elle est menacée sans qu'on puisse y être.

Fonder coûte cher et définitivement : quatre à huit habitants qui partent **pour de bon avec
leurs métiers** - le panneau nomme ce que le village perd -, une nef retenue tant que la colonie
vit, et des soldats laissés sur place. Quatre côtes, quatre vocations, et une colonie qu'on
néglige finit par ne plus être à vous.

### Hauts faits, prestige et fin de règne

Cinquante-quatre hauts faits en cinq catégories - « tenir un assaut sur trois fronts sans perdre
un homme », « élu des quatre Olympiens », « traverser un hiver sans vider le grenier », « percer
les murs d'une cité tenue par un autre joueur ». Ils alimentent un **score de prestige** détaillé
ligne à ligne. Quand vous jugez le règne accompli, **abdiquez** : le score se fige et les aèdes
vous donnent un titre, de « Roi de pacotille » à « Égal des dieux ».

Et le prestige d'un règne achevé se convertit en **héritage** pour le suivant : murs debout,
découverte acquise, héros déjà connu qui vient sur un mot. La difficulté monte en regard, et **la
Troade se souvient** - un règne de pillard recommence entouré d'ennemis.

![Hauts faits et prestige](docs/hauts-faits.png)

### Cinquante-cinq missions comme fil rouge

Toujours un objectif à l'écran, toujours une récompense à la clé : des provisions du premier jour
jusqu'au Palladion lui-même. Chaque réclamation finance l'étape suivante : pas de temps mort.

Et elles ne sont pas une liste posée à côté du jeu : **chaque mission a un bouton qui ouvre
l'écran où elle se joue**, le bandeau du haut porte le fil complet acte par acte, et une
récompense réclamée laisse une ligne au journal comme une bataille. Trois missions ouvertes à la
fois, **jamais au-delà de l'acte en cours**.

| Le suivi, toujours à l'écran              | Le fil complet, cinq actes                     |
| ------------------------------------------- | ---------------------------------------------- |
| ![Le suivi des missions](docs/missions.jpg) | ![Le fil rouge complet](docs/missions-fil.png) |

### Les annales du règne

Un relevé chiffré toutes les trente secondes : greniers, garnison, menace, ambiance, faveur,
remparts, prestige. Quatre graphes dessinés en SVG comme le reste du jeu, avec la **pente par
minute** de chaque série - c'est elle qui répond à « est-ce que ça monte ? ». Les annales
traversent les actes, là où le journal repart à chaque chapitre.

### L'ambiance du village

Fêtes, victoires et greniers pleins **exaltent** le village (production accrue). Famine, défaites
et choix cruels le rendent **morose**. Sous 25 : **mutinerie** - ouvrez les greniers, promettez
(et tenez parole !), ou réprimez dans le sang. À 0, vos soldats désertent.

### Une bande-son entièrement synthétisée

Pas un octet d'audio téléchargé : tout est fabriqué à la volée en **Web Audio**. Au village, une
flûte de berger égrène une **pentatonique majeure** (aucun demi-ton : il est musicalement
impossible d'y sonner inquiétant) au-dessus d'un bourdon qui ne s'interrompt jamais. **Une note
toutes les deux secondes et demie, pas davantage** : le défaut d'une musique fatigante n'est ni
son mode ni son volume mais son nombre d'attaques, et celle-ci en compte vingt-quatre à la minute
là où la version précédente en comptait cent soixante. Les cors montent à l'alerte, le tambour de
siège prend le relais quand la colonne touche les murs, et le chant de l'aède salue la victoire.

### Le village vous attend - et vous menez la caméra

Cycle jour/nuit en temps réel. **Dès que le jeu quitte l'écran, le village s'endort** : autre application, autre
onglet, téléphone en veille ou page fermée. Ni assaut, ni maladie, ni deuil, et les chantiers comme les recrues
reprennent où ils en étaient. Seules les récoltes rentrent, huit heures au plus, et la fenêtre « Pendant votre
absence » les annonce ; le siège sans fin, lui, n'en donne pas. Une seule horloge fait foi, `horloge.ts`.
Façon **Sims**, les boutons **×1 ×2 ×4 ×8** (touches 1-4) accélèrent tout, avec retour
automatique en ×1 pendant les batailles. Et la carte se manipule : **molette** pour zoomer là où
pointe le curseur, **glisser** pour se déplacer, **double-clic** pour rendre la main à la caméra
automatique.

Le bandeau du haut se lit en **deux rangs** : ce que le village *possède*, puis ce qui lui
*arrive*. Chaque jeton ouvre au survol un **encart chiffré** qui dit à quoi il sert, ce qu'il vaut
et ce qui le fait bouger. Et tout menu se referme de trois façons : sa **croix**, la touche
**Échap**, ou un clic à côté.

## Systèmes de jeu, en un tableau

| Domaine | Ce qu'il contient |
| --- | --- |
| **Ressources** | bois, pierre, grain, bronze, faveur divine, population **nommée** |
| **Bâtiments** | **11** domaines × 4 niveaux, art SVG propre à chaque niveau ; l'Agora gouverne le niveau maximal des autres, 2 chantiers simultanés |
| **Défense** | 4 niveaux de remparts, jusqu'à 4 tours d'archers, **5 ouvrages intérieurs**, **la Redoute** qui riposte à la brèche, structure par pan et brèches indépendantes |
| **Armée** | **7 unités** (lancier, archer, hoplite, frondeur, peltaste, bélier, char), 3 postures, 2 façons de tirer, pans assignables, moral de troupe |
| **Plan de défense** | posture, tir et pan de chaque unité **et de chaque héros**, réglés en temps de paix, adoptés à chaque bataille |
| **Héros** | **8**, passif + capacité, niveaux 1→5, entretien, arc narratif **mortel**, visibles sur la carte et au premier rang |
| **Champions ennemis** | les huit mêmes noms, retournés contre vous, manœuvre annoncée avec son décompte |
| **Village vivant** | métiers de naissance, âges (2 ans par journée), foyers, naissances, transmission du métier, pyramide des âges |
| **Dynastie** | un chef nommé, **12 traits**, mort de vieillesse, héritier choisi parmi les lignées, interrègne qui coûte |
| **Dieux** | 4 Olympiens, ferveur à 7 paliers, **12 grâces** permanentes (trois par Olympien), **5 oracles** payants, colère graduée à 4 paliers, **12 reliques**, **4 rites d'hécatombe** |
| **Offensive** | **8 places fortes** à piller, secourir **ou assiéger**, ouvrages ennemis à abattre, étoiles, garnisons qui se renforcent |
| **Économie** | cours flottants sans tirage, caravanes à risque figé, **2 types de navire**, escorte, traversée forcée |
| **Progrès** | **23 découvertes** à prérequis, une recherche à la fois, **6 merveilles** dont une seule par partie |
| **Diplomatie** | relations par village, présents, pactes, mariages irréversibles, tributs, trahisons |
| **Santé** | **4 souches** de fièvre, lazaret, 3 découvertes de médecine, morts nommés |
| **Colonies** | 4 côtes, 4 vocations, 3 épreuves, colons qui partent pour de bon |
| **Multijoueur** | asynchrone **sans serveur** : carte de défense, rapport de raid, vérification par rejeu, honneur et 5 rangs, revanche |
| **Contenu** | **41 dilemmes**, **55 missions** en 5 actes verrouillés, **54 hauts faits**, campagne en 5 actes |
| **Modes** | bac à sable, **campagne « La Chute »**, **siège sans fin**, **défi hebdomadaire** à graine partagée, plus **Nouvelle Partie +** |
| **Temps** | saisons × 6 météos, cycle jour/nuit, vitesses ×1→×8, pause dès qu'on quitte le jeu, récoltes d'absence jusqu'à 8 h |
| **Tests** | **2 426 tests** Vitest et **7 parcours** Playwright de bout en bout |
| **Sauvegarde** | `localStorage`, 3 emplacements, export/import en texte - aucun serveur, aucun compte |

## Stack

- [Vite](https://vitejs.dev) + [React 18](https://react.dev) + TypeScript (strict)
- [zustand](https://github.com/pmndrs/zustand) + immer pour l'état du jeu (battement à 4 Hz)
- Rendu **SVG et WebGL 2, entièrement par code** - zéro asset externe, une seule dépendance graphique, [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), pour alléger les modèles vus de loin
- Son 100 % **synthétisé en Web Audio** - zéro échantillon
- Aucun backend : jouable en statique, sauvegarde locale

Le style graphique (lumière au nord-ouest, ombres portées vers le sud-est, aucun contour noir,
tirages déterministes) est documenté dans [`docs/STYLE-ART.md`](docs/STYLE-ART.md). La feuille de
route et la dette connue vivent dans [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Développement

```bash
npm install
npm run dev       # http://localhost:5173
npm run dev:test  # mode test : ressources illimitées, chantiers/recrues instantanés,
                  #    bouton « Attaque » pour déclencher un assaut à la demande
npm run build     # production dans dist/ (châssis, art et récit en trois morceaux)
npm run preview   # tester le build
npm test          # 2 426 tests Vitest sur les règles du jeu
```

Les sept parcours de bout en bout sont en Playwright **Python** - la technologie déjà présente au
dépôt plutôt qu'une dépendance de plus :

```bash
npm run dev:test -- --port 5199 --strictPort   # dans un terminal
python3 scripts/e2e.py                         # dans un autre
```

La version en ligne est servie par Cloudflare (fichiers statiques, voir `wrangler.jsonc`) :

```bash
npm run build && npx wrangler deploy
```

### Regénérer les captures du README

Les images de ce fichier sont **reproductibles** : chaque vignette pose un état de jeu précis
(saison, bâtiments, héros, panneau ouvert…) avant de photographier l'écran.

```bash
npm run dev -- --port 5199 --strictPort   # dans un terminal
npm run captures                          # dans un autre
```

Le script cherche un navigateur **déjà installé** avant d'en télécharger un : le Chrome ou l'Edge
du poste d'abord, puis le chromium du Playwright Python qui sert aux parcours e2e. Il échoue si la
moindre erreur JavaScript survient pendant les captures : c'est aussi le test de fumée du projet.

## Ce qui reste

Le détail vit dans [`docs/ROADMAP.md`](docs/ROADMAP.md). En résumé :

- **Accessibilité** - rien n'a été fait, et le jeu est désormais assez riche pour que ce soit
  gênant : palette daltonisme, taille de texte, `prefers-reduced-motion`, focus clavier
- **Équilibrage d'ensemble** - une vingtaine de systèmes se sont ajoutés en peu de temps, et leurs
  multiplicateurs se cumulent : il faut un banc d'essai qui joue mille minutes sans écran
- **Mobile** - à éprouver sur de vrais appareils (chauffe, cadence, encoches)
- **Localisation EN** de l'interface (la structure des textes est déjà centralisée)

---

*Projet personnel - codé avec amour pour la mythologie grecque.*
