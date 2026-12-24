# PALLADION - Chronicles of the Trojan War

[Français](README.md) | English

> The *Palladion*: Athena's statue, fallen from the sky - as long as it stands in the city,
> Troy cannot fall. A divine talisman the town's survival depends on: exactly the wager of
> this game, where your standing with the gods decides how well you weather an assault.

**A village-management game set during the Trojan War.** Build, defend, honour the gods - and
watch your village **genuinely change appearance** with every upgrade, every season, every
breach. Then publish your city as a hundred-and-twenty-character code, and let a friend come
break his teeth on it.

**100% front-end** (React + TypeScript + SVG + WebGL 2), local saves, deployable as a static site.
Not one image, not one sound downloaded: **everything is drawn and synthesised by the code** (only the
install icons are PNG files, rendered from a vector drawing).

**Play, on phone or computer: <https://palladion.mtsoutienscolaire.workers.dev>**

| From a hamlet…                                     | …to a city of legend                                          |
| --------------------------------------------------- | ------------------------------------------------------------- |
| ![Village in its first spring](docs/village-debut.jpg) | ![Complete city, eleven domains at level 4](docs/village-max.jpg) |

## What makes PALLADION different

### The duel: raid another player's village, with no server

The game has **no server and no accounts**. Multiplayer therefore takes the shape of **mail**:
three codes that travel as text, in a message, an email, whatever you like.

You **seal your defence card** - about a hundred characters, `PALL-D1-AQBOGE…` - and hand it
over. It publishes a **target**: your walls and their current structure, your towers, the
Redoubt, the inner works, your garrison, **your entire defence plan**, your heroes, your
chief's temperament. It contains none of your stores, none of your building works, none of
your inhabitants - reading it gives no way to take over your reign.

Your friend pastes that code on his machine, **sees your city before committing**, assembles
his column, picks which wall sections he comes through, and fights **against your plan**. He
sends you back a report; **your own client replays the assault** from the seed it carries and
compares. "The simulation confirms" → it applies. Otherwise → refused, with its reason.

The anti-cheat is therefore **reproducibility**, not a signature. The same report presented
twice is refused; a single changed character is refused; a report matching no card you ever
issued is refused. And the loot is capped, computed on the card you **issued**: publishing is
never signing a blank cheque.

It is also the first time the **defence plan** you set in peacetime faces an actual person.

### "The Fall" - a campaign in five acts

The campaign follows the Iliad - the thousand ships, Achilles' wrath, beneath the walls, the
river, the horse - but from a vantage point the epic never takes: **you are not Troy**. You
hold a village of the Troad on the armies' road, and the great war crushes you by accident.

Each act **imposes an inherited situation** rather than a fresh start: the buildings standing,
the garrison, the season, the sky, your standing with the gods - down to a wall section already
down in Act IV, which therefore opens mid-siege. Objectives don't ask for totals but for **a
way of holding**: "three assaults without a single section giving way", "an assault without
losing a man", "the fourth tower before the night of the sack". Each can be lost, and you retry
the act, not the campaign. Some heroes impose themselves without ransom because the story brings
them: Hector in Act III, Achilles in IV, Aeneas and Cassandra in the ashes of V. And each act
has **its own ground**: the sand of Sigeum, the mud of ten years of camp, the dust of the siege,
the Scamander in flood, the ash of Ilion.

![The prologue of Act I](docs/campagne.jpg)

### Zeus takes you by the hand

Your first game doesn't open on a wall of help text: the lord of Olympus comes down and teaches
the lesson himself, in fifteen steps. Each time, the whole screen goes dark **except the thing
you must touch** - and clicking "next" isn't enough: the steps that matter demand the gesture.
Build the farm, put a farmhand in it, raise the wall, open the temple. You can neither get lost
nor skim.

![Zeus's lesson](docs/tutoriel.jpg)

### Buildings that evolve **visually**

Every building is drawn **in SVG by code**, in textured volumes (tiles, stone, thatch, furrows),
with a distinct look per level. The ramparts go from a stake palisade → to a dry-stone wall → to
a crenellated rampart → to the high walls "built by Poseidon", with artwork specific to each
level **on both faces of the wall**: masonry and arrow slits outside, buttresses, exposed
tie-beam ends and stairs inside. The same holds for the ten other domains. Damage shows and
**stays**: cracks, collapsed sections, torn gates - but after an assault, felled buildings
**raise themselves** over five seconds back to the level they had. And the village **lives**:
villagers strolling, an ox cart, goats, sheep, smoke and braziers.

### The city in relief, and the chief you embody

The village can now be explored **in 3D**. You compose your chief (outfit, build, hair, beard,
headgear), then walk the city: talk to its people, watch the forge and the quarry at work, step
into the temple, climb the ramparts and towers, stand in the middle of an assault. The chief
**does not fight**. The engine is written for this game, in WebGL 2, with no ready-made 3D engine and no
image: shapes, materials and movements all come from code. Its one loan is meshoptimizer, which lightens distant models.

Left to right: the 2D map, the first 3D version, the current one.

![2D map, first 3D, current version: full city, early game, winter](docs/3d-avant-apres.jpg)

**Four levels rebuilt for every element.** 2D above, 3D below, from level 1 to level 4.

![Gate, agora, temple and houses, levels 1 to 4, in 2D then 3D](docs/3d-niveaux-ville.jpg)

<details><summary>Forge, quarry, harbour and farm</summary>

![Forge, quarry, harbour and farm, levels 1 to 4, in 2D then 3D](docs/3d-niveaux-metiers.jpg)

</details>

**Then everything reworked at eye level.** Walls, gate, agora, temple, houses, barracks, redoubt, forge,
quarry, sawmill, harbour and farm were refined at all four levels without changing their layout: thatch
laid in sheaves, tiles one by one, plaster that lets the brick show, carved pediments, tools next to the
people who use them. Streets have their cobbles, kerbs, stalls and wash-houses; the approach road its
lavender and poppies; the horizon its fields, river and hamlets. Expeditions received the same materials.
Every building was photographed before and after, from the same angle at the same hour, at each level.

![Before and after at eye level: temple, barracks, forge, harbour and gate](docs/3d-peaufinage.jpg)

![Chief creation, agora, forge, top of a tower](docs/3d-chef.jpg)

**A living town.** It grows denser with the average level, from hamlet to capital, and its plaster
peels less and less. Craftsmen and farmers perform real gestures, building sites rise in stages,
walls keep the marks of assaults. Dogs, cats, hens and pigeons live in the streets; season,
weather and time of day change the light.

**Battles at ground level.** Fighters walk around buildings and only enter through the breach or
the gate. The melee forms a crescent around the breach, and the winners cheer before the report
appears. Expeditions are played in relief too: eight kinds of places, four terrains.

![The breach seen from the streets, assault from the sky, march on a fort, approach to a hamlet](docs/3d-batailles.jpg)

**Gods, damage, defences.** Zeus, Poseidon, Athena and Ares appear above the front and act on the
stone and the soldiers. A building that is hit cracks, burns, falls into ruin, then rises again
behind scaffolding. Acropolis, bastion, galleries, postern and cistern are real structures you can
enter and shoot from. During an assault the camera can follow the action by itself: ram, breach,
hero or plain soldier.

![Before and after: the four gods, a damaged building, a breach](docs/3d-dieux-degats.jpg)

**A living plain, smoother walking.** Grass grows under the chief's feet, bends in the gusts and
flattens as he passes; it is generated on the GPU, with nothing stored. Clouds are volumes lit
through by the sun, and their shadows drift across the plain. The cape follows the chief: it
lifts as he sets off, flies when he sprints and lags behind in turns. He jogs by default, sprints on
demand, and the camera follows without
jolts: on the same route, its worst jump is ten times smaller. Gamepads work, with analogue
walking speed.

![Before and after: the plain, the wheat, the cape at a run, the foot of the gate](docs/3d-herbe-ciel-cape.jpg)

Two rules changed along the way: in peacetime, damaged buildings and walls repair themselves in two
minutes of game time; a ruin left by a god is cleared away, but the lost level is gone for good.

| Control | Effect |
| --- | --- |
| **WASD** (by key position), arrows or click | jog; a double-click or a long trip is sprinted |
| **Shift** / **Space** | sprint / jump |
| **E** | talk, climb, interact with a place |
| **B**, or the “Ordres” button | give an order: build, upgrade, hire; the camera goes to the building site |
| **R** | build or upgrade the building you are standing at |
| **Esc** | switch to the sky view |
| **G**, or the mini-map | go to a place |
| **Q** / **E** (by key position), **C** (sky view) | rotate / re-centre the city |
| **V** / **B** / **F** (assault) | follow the action / next viewpoint / most threatened front |
| **5** to **8** (assault) | Zeus, Poseidon, Athena, Ares |
| **Gamepad** | sticks: walk and look; right trigger or bumper: run; bottom, left, top buttons: jump, act, go to a place |
| **I** | measure smoothness and export the session log |
| **Carte 2D** | back to the original map, also the fallback without WebGL 2 |

**Flaws found by looking at the images, then fixed**: forest losing its leaves from the sky, cape
pierced by the arm, fighters inside walls, floating passers-by, leather-looking grass, a tree in
the middle of a street, gate left open during an assault, works finished ahead of time. Then:
invisible damage on buildings, three gods out of four with no visual, event pop-ups covering a
fight, a picture frozen for up to 3 s on opening and 0.5 s whenever a building was finished (0.2 s
at most now). Finally: laurels as white as coral under the snow, wheat turning white against the light,
sage as tall as a man, a chief posted in front of a house instead of the breach, a picture frozen for
half a second at the first assault.

**On a phone** the game is played in landscape: held upright, it offers to switch to landscape and full
screen (on iPhone you have to turn the device yourself). The screen belongs to the city: **a single
bar** at the top (stores, people, what is urgent, time, Menu), **one sheet at a time**, always on the
right, the same “Ordres” menu as on a computer, and the battle orders in one row under the thumbs. **The camera sticks to the finger**: the spot
of the plain you touch stays under it while you drag (0 pixels of drift measured), two fingers zoom,
turn and tilt around what they hold, and the view glides a little when you let go. As the chief, a stick
appears under the left thumb, with "Jump" and the action of the moment under the right one. Zeus's
lesson works by touch: his card sits next to what it shows and shrinks to the order to follow when a
panel opens. The game installs on the home screen and reopens offline. The picture aims for the real
pixels of the screen: the first time, the game **measures the phone** behind the opening curtain, takes the
finest picture it can hold, and remembers it. The menu
lets you force a quality and shows the measured frame rate.

**What a real phone's log changed** (Galaxy S25 Ultra, 24 December 2026). The automatic setting was wrong: nineteen
quality changes in two minutes, a 100 to 283 ms hitch each time, and the lowest picture on a chip that was not to
blame. A phone does not report its GPU time, so the game was guessing while you played. Now it measures once, behind
the curtain; distant models are carved on a separate thread (100 ms taken from the game instead of 980); solid
surfaces are drawn without a hole test and every house, passer-by and patch of grass picks its own detail (2.65
million triangles down to 2.03 behind the chief, 2.32 down to 1.13 in the shadows); a changing season no longer
freezes the picture; and the chief, who was drawn one frame behind his camera, shakes by 0.09 pixels instead of 6.6.
Townsfolk no longer pile up behind him: they greet him, walk around him and move on.

**The next log gave the reason for the low quality**: not the phone, the picture. At medium detail one frame took the
chip 23 to 24 ms, when sixty frames per second leave 16.7; with almost no pixels it still took 5 to 8, all geometry and
shadows. So the ground is now painted once and kept in tiles instead of being computed for every pixel of every
frame; shadows are kept for as long as they cover the view; distant walls skip their stone grain; distant models come in
sooner; and a building that finishes arrives already sorted from a background thread (longest frame for the forge:
135 down to 67 ms with the processor slowed four times). On an Intel UHD chip, level 3, daytime, 1560 × 656: sky view
172 down to 80 ms, square 128 to 84, gate 132 to 80, entrance 134 to 84, path 155 to 81. The following log
partly confirmed it: the reference frame drops from 24 to 15.4 ms and the phone holds sixty frames per second at medium
detail instead of the lowest, though not at full resolution: 85% of the width and height behind the chief, 70% from the
sky.

**That same release broke the game on the phone**, and the computer tests had missed it. The ground was black over
three quarters of the map: phone chips count on 16 bits where computers use 32, and the ground tile numbers overflowed.
The 3D view also stopped on the way down to the chief in a reopened game, because a shadow computed for the sky view was
reused on the ground. Both are fixed, a test now checks every shader asks for 32 bits, the 3D view reopens by itself if it ever
stops, and simplified terrain keeps its edges, which removes the black slivers around the plain.

**The log after that** shows no error and no 3D stop, but the picture still froze at three moments. Longest frame, measured
on a PC that takes as long as the phone on this work: rampart site 261 down to 26 ms (the palisade was rebuilt at every
stake; it now arrives whole and only shows what is planted), a finished barracks 207 to 26 ms (the city ground is now
painted on a background thread), an expedition opening 4.5 down to 0.23 s (the enemy ground was painted with five hundred
separate blurs). Each frame also takes a third less computing, 3.65 down to 2.42 ms from the sky. The frame rate also
dropped from 60 to about 50 after seven minutes. Heat was the first suspect; everything now points to rain.

**The evening log** confirms those fixes on the phone: 18 hitches instead of 73, none above 200 ms, 166 ms at worst instead
of 4.7 s. It also shows two drops to about 45 frames per second exactly four game minutes apart, which is how long a spell
of weather lasts. On an Intel chip, a rainy frame cost 122 ms from the sky against 70 when dry; it now costs 79 (125 down to
95 behind the chief, 87 when dry). Rain now computes only what shows, its first drop is rehearsed behind the curtain, and
detail comes back within about twenty seconds once rain or battle ends. On a phone, the city hidden behind a full-screen
panel redraws one frame in ten, so panels scroll smoothly (30 to over 130 frames per second on that chip). Damaged wall sections are built on a
background thread during an assault. The log now records the weather and when the game leaves the screen.

![Left, the detail the game stayed at on the phone; right, the one it should hold](docs/telephone-finesse.jpg)

**Full quality on the phone** (25 December 2026). On a Galaxy S25 Ultra the game stayed at "low" quality, and dropped to "minimal" in
the rain. Once rain was fixed, two causes remained. The opening benchmark was pessimistic: taken on a chip still asleep, with every
shadow redrawn each frame, it then served as a permanent ceiling. It now wakes the chip and moves the camera, and is only a starting
point: after twelve comfortable seconds the game tries one step up, judges it within two seconds and remembers what holds. And a frame
cost too much. On a laptop's Intel UHD chip, level 3, 1560 × 720, camera walking:

| One frame, in ms | Before | After |
| --- | --- | --- |
| "Low", behind the chief | 89 | 59 |
| "Low", from the sky | 86 | 66 |
| "High", behind the chief | 121 | 79 |
| "High", from the sky | 108 | 84 |

Before and after photos show no visible difference. Distant models are simplified by
[meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT licence); each blade of grass is computed once, then read back; shadows read
eight bytes per vertex instead of thirty-two, are painted one map at a time and only where they will show; on foot, whatever a wall hides
is no longer sent to the graphics chip; each material has its own program; and an image computed smaller is enlarged along its edges
instead of being stretched. The curtain now waits for distant models and a gauge shows progress. **The effect on the phone itself is
still to be measured.**

![The same places at "minimal", then at "high"](docs/telephone-haute.jpg)

![The phone, before and after: walls, assault, breach and end of an expedition](docs/telephone.jpg)

**Seeing the battle on a phone.** Three tiles sit on the left edge, one per front: both sides move live on either
side of the wall, with their numbers and what is left of that section. Tapping a tile takes the camera right up to
that front; automatic follow moves between them on its own. Orders fold into a single pill.

**On expeditions, the chief follows his men**: he runs behind the column, stands a few steps from the thickest of
the fighting where no wall or house hides it, goes through the breach with them, and keeps his eyes on the fight.
Pushing the stick hands control back; "Suivre" resumes. The same follow exists from the sky.

**Everything reads at a glance**: all 223 dilemma, outcome and hero-arc windows fit a 748 × 330 screen without
scrolling. Losses show in red and gains in green, next to the resource icon.

**Nothing is written on the picture**: no names, no icons. Only the building you touch is outlined, with a pale line edged in its
own colour, the one used on the map, for as long as its panel or conversation stays open.

**The chief no longer sticks to walls.** A screen recording from the phone showed a steady sixty frames per second
and still a jerky walk: the walk itself was jerky. He now follows the true slope of whatever stops him, round huts
included (time spent stuck over four hundred random walks: 8.9% down to 3.3% early on, 19.6% down to 9.3% at level
3); he is no longer moved by up to 1.3 m in one frame at the foot of the rampart stairs; the view follows the thumb
through a spring and finishes its turn when the finger lifts; and the camera swings behind a sideways run even when
the stick dips slightly downwards.

![A dilemma, an absence report, the forge being touched and its outline, three fronts followed live, and the chief at a fort then in the melee](docs/telephone-batailles.jpg)

**Known limits**: in a fresh browser the view opens in about 9 s, including 1.5 s of frozen picture at
the very start; that is about one second more than before the polishing pass. On the development PC (laptop
RTX 5060) the GPU spends 6.4 to 11.4 ms per frame depending on the view at 1600 × 900. At 1920 × 1080
the game holds 72 frames per second, assaults included, with a few frames of 35 to 100 ms during the
battle; detail drops by itself when the card struggles, then climbs back after a calm spell; at the
lowest tier the grass is gone. Nothing was tried on a modest machine or a physical gamepad
(only a simulated one). The phone was tested by emulation in desktop Chrome, portrait and landscape:
neither heat nor frame rate were measured on a real device. When the follow camera jumps from one
front to another, a roof may cross the picture for a second or two. Soldiers and townsfolk sometimes
walk through each other near a door, and the rubble of a breach vanishes at once when Poseidon
closes it. Duels have no battle scene. An idea to explore: letting the chief progress, and
fight.

### Four seasons and a sky that changes everything

Four game days per season. **Spring** brings up the wheat, **summer** hardens the ground and
opens the sea, **autumn** fills the granaries, **winter closes the sea** - the port runs at a
third, overseas strongholds out of reach, unless Poseidon has granted you his grace. Over that,
weather that turns: **rain** slackens bowstrings, **fog** cuts tower range, **storm** makes the
lightning heavier, **snow** slows the columns. None of it is merely a number: the foliage turns
then falls, snowdrifts settle in.

![Winter over the Troad](docs/saisons.jpg)

### Assaults played out before your eyes, and orders to give

Armed bands attack regularly, and your scouts announce **the composition of the wave, the
promised reward, and sometimes the name of the champion leading it** - one of the eight heroes
of the Trojan cycle, precisely the ones you can recruit, with his manoeuvre announced in advance
and its countdown. The wave then splits across **several fronts**: each wall section has its own
structure points and **can give way alone**.

And you don't just watch: you command. Three **line stances** (hold, shield wall, charge), two
**ways of shooting** (flat, arcing), a **wall section assignable per unit type** and **per hero
by name**. All of it is set **in peacetime** in a permanent defence plan that every battle adopts
at its opening. **Morale** matters: below a threshold, men break one by one rather than melting
away to the last - and a hero still standing lowers that threshold sharply.

Once the wall is breached, there is still something to fight with: five **inner works** attested
in Bronze Age citadels (acropolis wall, gate bastion, the galleries of Tiryns, postern, cistern
cut into the rock) and **the Redoubt** - a scorpion platform, silent while the wall holds, which
opens fire at the breach on whatever has *come in*.

![An assault on three fronts](docs/bataille.jpg)

### Every inhabitant has a name, a trade, an age - and a family

A villager is born a farmhand, woodcutter, stonecutter, smith, priest or docker. **At his own
trade he gives fully; elsewhere, 55%.** Nobody takes a post on their own: it's your decision
every time a building is finished, and a workshop left empty plants a red sign on the map.

One game day is worth **two years of life**. Inhabitants age (a child helps without replacing
anyone and cannot bear arms; an elder gives less and eventually dies), **make households**
between different houses, and a child born in a household **learns one of its parents' trades**.
Marrying your smith is giving yourself smiths; letting him die unmarried is losing the forge
with him. But a decimated village no longer ends up in the hands of children: births stop at a
quarter of the population, and beyond a third the eldest come of age.

The same trade-off applies to the army: **a soldier is one villager fewer** - he leaves the
workshop, stops producing, and eats double.

### A chief who ages, dies, and is replaced

You are no longer an abstraction. Your chief has a name, a house, an age, and **two traits out
of twelve** that change the game - builder, man of war, son of the soil, impious, beloved of the
people, hard hand, raider, prodigal… None is a gift: each gives on one side and takes on the
other.

He ages on the same clock as his subjects, and he dies. The throne then falls **vacant** - it
enthrones nobody in your stead. You choose an heir among the adults of the village's houses,
each with his own traits, shown before you choose. And crowning someone **removes him from the
village**: you lose an arm, and his trade with him. That's the trade-off.

The founder has no traits at all: he is the flat baseline, and temperament enters the dynasty at
the first succession.

### Eight heroes - fed, and lost

They aren't bought: they come when the city is worthy of them. Hector wants level-3 ramparts and
Zeus in favour; Odysseus a port and Athena's trust; Achilles blood already spilt. Each brings a
**permanent passive** and an **ability** to invoke in battle, gains levels by fighting - and
**eats every minute**. Three unanswered upkeep reminders and he takes to the road again.

They are real inhabitants: you see them **walking the village square**, each in his own colours
and under his own name, and they **come down to fight** in the front rank. A hero brought down
in the melee isn't struck from the roster - he's wounded, and his ability stays unavailable while
he recovers. Only his own story arc can kill him.

Above all, each goes through a **branching arc** whose branches don't all replay: Achilles can
die under Paris's arrow, or survive uselessly; Hector can go out to meet his fate, or obey and
never grow again. **Heroes must be able to die** - that's what makes their presence tense rather
than comfortable.

| The heroic household              | A choice with no way back              |
| ------------------------------------- | ------------------------------------- |
| ![Heroes panel](docs/heros.png) | ![Hector's arc](docs/heros-arc.png) |

### Raid, rescue… or besiege

Eight strongholds of the Troad, each with its **painted setting** and its **works to bring down**
- the chief's tent, the warehouse, the keep, the guardhouse - one of which is a **heart** whose
fall decides the raid. Three ways to march on them:

- **Raid** - high loot, but Zeus Xenios dislikes it, the threat rises, and the village
  **remembers**: its garrison will be fuller on your next visit.
- **Rescue** - when a besieged village calls for help, you have a few minutes to decide. No
  loot, a real chance of losing men for nothing - but the gods' favour and an **alliance**:
  regular tribute, and reinforcements who climb your ramparts and fall before your own men,
  recognisable by their olive-green tunics.
- **Besiege** - not a battle, a **duration**. You post men before the place; they stay, they eat
  your grain every day, they wear down. You cut the water, burn the harvests, mine the wall. The
  place weakens day after day and eventually **offers its surrender** - which you accept, or
  not. And the men posted there are not defending your village: an assault taken meanwhile is
  felt all the way to the camp.

![The assault on the city of Lesbos](docs/expedition.jpg)

### The Olympians, allies and judges - and it shows

- **Zeus** - lightning falls on the attackers; his law of hospitality (*xenia*) punishes whoever
  shuts his door on a suppliant.
- **Poseidon** - knits your rampart stones back together, including sections already down.
- **Athena** - aegis in battle; if she trusts you (standing ≥ 25), **she whispers the hidden
  outcome of dilemmas**.
- **Ares** - fury in combat, faster recruits; capricious and vindictive.

**Fervour** (−100 to +100) doesn't only change numbers: it changes the **staging**. Zeus's chosen
sees a purple bolt split the sky; Athena's, an aegis with a Gorgon's head; Ares's, a bloody aura
and crows. And an **offended** god produces a **pale, aborted** visual - the bolt doesn't even
reach the ground. The punishment is seen before it is counted.

Four levers, and they aren't equal. A **sacrifice** (50 measures of grain) buys standing.
Standing is **spent** in a tree of **twelve permanent graces**, taken in order and never taken
back. **Oracles** sell a true answer at rising prices - they never lie and never charge for
nothing. And the **hecatomb** commits an entire season: a hundred beasts, once per season, and
you choose which of the four rites - the king's truce, the bulls cast into the sea, the goddess's
peplos, the blood on the altar. The question isn't "do I sacrifice" but **what season do I decide
to have**.

A slighted god, meanwhile, sends calamities of his own, at a pace that tightens with the offence
- lightning and broken oaths, earthquake and a closed sea, skill withdrawn from the craftsmen,
panic breathed into the ranks. Always repairable in the same beat by a sacrifice.

![The pantheon](docs/pantheon.png)

### Moral dilemmas with consequences

Forty-one dilemmas with **multiple outcomes**, drawn when they open: refugees begging for asylum
(sincere… or infiltrated raiders), Zeus disguised as a beggar, a wooden horse abandoned at your
gates (*"I fear the Greeks, even bearing gifts!"*), Hector's envoy demanding spears… Some
outcomes are **deferred**: traitors strike after dark. Athena's whisper reads the outcome
**already drawn**: it structurally cannot lie.

![A dilemma](docs/evenement.png)

### A living market, convoys, and a fleet

The port is no longer a vending machine. Commodity **prices** drift towards what the world
imposes - drought burns the fields and grain rises, winter closes the sea and makes everything
dearer, an assault taken has the whole coast calling for stone - **slowly and with no dice
rolls**: watching for a good price is a decision, and you can tell yourself "I'll sell at the
next reading" and be right.

Selling at the quay is safe and mediocre. Loading a **caravan** for a stronghold is the full
price plus distance, against time and a risk **computed on what that village thinks of you** -
risk and gain frozen at departure, because recomputing them on return would be unfair. Routes
close for three named reasons.

And the port **builds hulls**: the penteconter that fights, the freighter that carries. A galley
**escorts** a convoy and drops its risk; holds let you **force the strait** in winter and bring
back extra loot. The port's level caps the fleet, and the sea **takes** hulls on every return:
this is not a one-off purchase.

### Discoveries, wonders, scouts

**Twenty-three Bronze Age discoveries** with their prerequisites - the ploughshare, twisted rope,
the potter's wheel, Linear B, water supply - and **only one research at a time**: launching the
plough means giving up the forge bellows for three minutes. The effects are modest and permanent;
ten well-chosen discoveries say which city you meant to build.

And **six wonders**, of which **only one will be built per game**: it's the choice that defines a
reign, and it cannot be taken back.

**Espionage** is the paid, risky way to learn more without Odysseus or Cassandra: you send a
villager - one arm fewer while he's out - or you pay a tradesman. The report is true; if there's
nothing to see, you aren't charged.

### A Troad that remembers

Each stronghold keeps its own **standing** (−100 to +100), and the region is small: what you do
to one, the other seven learn. A **gift** buys back a grudge. A **pact** can be bought from
someone who already likes you. A **marriage** costs an inhabitant forever but seals an alliance
nothing undoes, at double tribute. An ordinary alliance breaks if standing falls back - and a
hostile village swells the threat hanging over you.

### The fever, and the lazaret

Plague isn't a dilemma but a **cycle**. It comes in through an identifiable door - a convoy back
from the Troad, the charnel left before the wall after an assault, a raid's loot, the crowding of
a village too populous for its houses - spreads according to conditions you can influence, kills
**named** inhabitants (so trades, so bloodlines), and ends.

Against it, the **lazaret**: beds you open at the temple, because the priests are the healers. A
bed saves a man **and** removes a carrier. A feverish man left standing gives only a third at his
post and infects his neighbours every day: the illness costs before it kills. Three medical
discoveries slow it down.

### Founding a colony

A second home overseas, which is **not** a second playable village - that would double the game.
It's managed by rare, heavy trade-offs: what it devotes itself to, what it ships, how you defend
it when it's threatened and you cannot be there.

Founding costs dearly and permanently: four to eight inhabitants who leave **for good with their
trades** - the panel names what the village loses -, a ship held for as long as the colony lives,
and soldiers left behind. Four coasts, four vocations, and a colony you neglect eventually stops
being yours.

### Feats, prestige and the end of a reign

Fifty-four feats in five categories - "hold an assault on three fronts without losing a man",
"chosen of all four Olympians", "cross a winter without emptying the granary", "breach the walls
of a city held by another player". They feed a **prestige score** broken down line by line. When
you judge the reign complete, **abdicate**: the score freezes and the bards give you a title,
from "Tinpot king" to "Equal of the gods".

And the prestige of a completed reign converts into an **inheritance** for the next: walls
standing, a discovery acquired, a hero already known who comes at a word. Difficulty rises to
match, and **the Troad remembers** - a raider's reign starts again surrounded by enemies.

![Feats and prestige](docs/hauts-faits.png)

### Fifty-five missions as a through-line

Always an objective on screen, always a reward at the end: from the first day's provisions to the
Palladion itself. Each claim funds the next step: no dead time.

And they aren't a list sitting beside the game: **every mission has a button that opens the screen
where it's played**, the top bar carries the full thread act by act, and a claimed reward leaves a
line in the journal like a battle does. Three missions open at a time, **never beyond the current
act**.

| The tracker, always on screen              | The full thread, five acts                     |
| ------------------------------------------- | ---------------------------------------------- |
| ![Mission tracker](docs/missions.jpg) | ![The full through-line](docs/missions-fil.png) |

### The annals of the reign

A numeric reading every thirty seconds: granaries, garrison, threat, mood, favour, ramparts,
prestige. Four graphs drawn in SVG like the rest of the game, with each series' **slope per
minute** - that's what answers "is this going up?". The annals cross the acts, where the journal
starts over with each chapter.

### The village's mood

Feasts, victories and full granaries **elate** the village (higher output). Famine, defeats and
cruel choices make it **sullen**. Below 25: **mutiny** - open the granaries, promise (and keep
your word!), or put it down in blood. At 0, your soldiers desert.

### A fully synthesised soundtrack

Not one byte of downloaded audio: everything is made on the fly in **Web Audio**. In the village,
a shepherd's flute plays a **major pentatonic** (no semitones: it is musically impossible to sound
ominous) over a drone that never stops. **One note every two and a half seconds, no more**: what
makes music tiring is neither its mode nor its volume but its number of attacks, and this one has
twenty-four a minute where the previous version had a hundred and sixty. War horns rise on the
alert, the siege drum takes over when the column reaches the walls, and the bard's song salutes
victory.

### The village waits for you - and you drive the camera

A real-time day/night cycle. **As soon as the game leaves the screen, the village falls asleep**: another app, another
tab, phone locked or page closed. No assault, illness or death, and building sites and recruits resume where they were.
Only harvests come in, eight hours at most, and the "While you were away" window lists them; the endless siege gives
none. A single clock rules it all, `horloge.ts`.
**Sims**-style, the **×1 ×2 ×4 ×8** buttons (keys 1-4) speed everything up, with an automatic
return to ×1 during battles. And the map is yours to handle: **wheel** to zoom where the cursor
points, **drag** to pan, **double-click** to hand control back to the automatic camera.

The top bar reads in **two rows**: what the village *has*, then what is *happening* to it. Each
token opens a **numeric tooltip** on hover that says what it's for, what it's worth and what
moves it. And every menu closes three ways: its **cross**, the **Esc** key, or a click outside.

## Game systems, in one table

| Area | What it holds |
| --- | --- |
| **Resources** | wood, stone, grain, bronze, divine favour, a **named** population |
| **Buildings** | **11** domains × 4 levels, SVG art specific to each level; the Agora governs the others' maximum level, 2 concurrent works |
| **Defence** | 4 rampart levels, up to 4 archer towers, **5 inner works**, **the Redoubt** that shoots back at the breach, per-section structure and independent breaches |
| **Army** | **7 units** (spearman, archer, hoplite, slinger, peltast, ram, chariot), 3 stances, 2 ways of shooting, assignable sections, troop morale |
| **Defence plan** | stance, shooting and wall section for each unit **and each hero**, set in peacetime, adopted by every battle |
| **Heroes** | **8**, passive + ability, levels 1→5, upkeep, a **lethal** story arc, visible on the map and in the front rank |
| **Enemy champions** | the same eight names turned against you, manoeuvre announced with its countdown |
| **Living village** | trades at birth, ages (2 years per day), households, births, trade inheritance, age pyramid |
| **Dynasty** | a named chief, **12 traits**, death of old age, an heir chosen among the bloodlines, an interregnum that costs |
| **Gods** | 4 Olympians, fervour across 7 tiers, **12 permanent graces** (three per Olympian), **5 paid oracles**, wrath graded over 4 tiers, **12 relics**, **4 hecatomb rites** |
| **Offence** | **8 strongholds** to raid, rescue **or besiege**, enemy works to bring down, stars, garrisons that reinforce |
| **Economy** | drifting prices with no dice, caravans with risk frozen at departure, **2 ship types**, escort, forced crossing |
| **Progress** | **23 discoveries** with prerequisites, one research at a time, **6 wonders** of which one per game |
| **Diplomacy** | per-village standing, gifts, pacts, irreversible marriages, tributes, betrayals |
| **Health** | **4 fever strains**, lazaret, 3 medical discoveries, named deaths |
| **Colonies** | 4 coasts, 4 vocations, 3 trials, colonists who leave for good |
| **Multiplayer** | asynchronous, **serverless**: defence card, raid report, verification by replay, honour and 5 ranks, revenge |
| **Content** | **41 dilemmas**, **55 missions** across 5 gated acts, **54 feats**, a campaign in 5 acts |
| **Modes** | sandbox, **"The Fall" campaign**, **endless siege**, **weekly challenge** on a shared seed, plus **New Game +** |
| **Time** | 4 seasons × 6 weathers, day/night cycle, ×1→×8 speeds, paused whenever you leave, harvests for up to 8 h away |
| **Tests** | **2,016** Vitest tests and **7** end-to-end Playwright journeys |
| **Saves** | `localStorage`, 3 slots, text export/import - no server, no account |

## Stack

- [Vite](https://vitejs.dev) + [React 18](https://react.dev) + TypeScript (strict)
- [zustand](https://github.com/pmndrs/zustand) + immer for game state (4 Hz tick)
- **SVG and WebGL 2 rendering, entirely by code** - zero external assets, a single graphics dependency, [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), to lighten distant models
- 100% **Web Audio synthesised** sound - zero samples
- No backend: playable as a static site, saves stay local

The art direction (light from the north-west, shadows cast to the south-east, no black outlines,
deterministic randomness) is documented in [`docs/STYLE-ART.md`](docs/STYLE-ART.md). The roadmap
and known debt live in [`docs/ROADMAP.md`](docs/ROADMAP.md). Both are written in French.

## Development

```bash
npm install
npm run dev       # http://localhost:5173
npm run dev:test  # test mode: unlimited resources, instant builds and recruits,
                  #    an "Attack" button to trigger an assault on demand
npm run build     # production into dist/ (shell, art and story in three chunks)
npm run preview   # test the build
npm test          # 1,910 Vitest tests on the game rules
```

The seven end-to-end journeys are in Playwright **Python** - the technology already present in
the repo rather than one more dependency:

```bash
npm run dev:test -- --port 5199 --strictPort   # in one terminal
python3 scripts/e2e.py                         # in another
```

The online version is served by Cloudflare (static files, see `wrangler.jsonc`):

```bash
npm run build && npx wrangler deploy
```

### Regenerating the README screenshots

The images in this file are **reproducible**: each one sets a precise game state (season,
buildings, heroes, open panel…) before photographing the screen.

```bash
npm run dev -- --port 5199 --strictPort   # in one terminal
npm run captures                          # in another
```

The script looks for an **already installed** browser before downloading one: the machine's Chrome
or Edge first, then the Python Playwright chromium used by the e2e journeys. It fails if any
JavaScript error occurs while capturing: it doubles as the project's smoke test.

## What's left

Details live in [`docs/ROADMAP.md`](docs/ROADMAP.md). In short:

- **Accessibility** - nothing has been done, and the game is now rich enough for that to hurt:
  colour-blind palette, text size, `prefers-reduced-motion`, keyboard focus
- **Overall balance** - some twenty systems have piled up in a short time and their multipliers
  compound: this needs a test bench that plays a thousand minutes without a screen
- **Mobile** - to be proven on real devices (heat, frame rate, notches)
- **English localisation** of the interface itself (the text structure is already centralised)

---

*A personal project - written with love for Greek mythology.*
