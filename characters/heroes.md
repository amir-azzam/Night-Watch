# Line Nine crew

Varrow is a river city of about 400,000 people at the bottom of a wide basin. Farms and pine woods cover the plateau above it. One highway leads out, and the army closed it with a line of numbered gates. The largest is Gate Six, which grew into a quarantine camp. Today is day 94.

Built from `heroes.json`, `docs/world.md` and `docs/design-v3.md`. Times are in seconds and distances in world units. Damage is per hit before modifiers. L is the team level minus 1.

| Hero | Class | Weapon | HP | Armor | Speed | Difficulty | Unlock |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| Pella | Mage | Flare staff | 1000 | 0 | 455 | easy | Free |
| Sivra | Support | Vial launcher | 950 | 5 | 455 | easy | Free |
| Brontel | Tank | Ballistic shield | 1400 | 25 | 410 | easy | Free |
| Ombru | Fighter | Ring burner | 1350 | 10 | 429 | medium | Reach 1,800 max HP in one run, or 300 gold |
| Kestil | Assassin | Sword | 850 | 0 | 514 | hard | Free |
| Dorrum | Fighter | Hammer | 1250 | 15 | 390 | medium | Free |
| Veskir | Marksman | Bow | 800 | 0 | 468 | hard | Land 300 critical hits in one run, or 300 gold |
| Nacreth | Controller | Cryo launcher | 900 | 5 | 449 | medium | Reach the boss on the quarantine camp, or 300 gold |
| Tullo | Summoner | Robots | 1000 | 5 | 455 | medium | Evolve two weapons in one run, or 300 gold |
| Torven | Marksman | Rifle | 1100 | 10 | 442 | medium | Free |

## Pella

[Concept art](art/pella.png)

Mage. Blow up crowds from far away.

A fireworks maker who turns signal flares into area blasts.

Pella is a lean woman in her late twenties with brown skin and a high, round puff of black curls held back by clear safety goggles. A charcoal canvas blast apron hangs to her knees over a faded black work shirt with rolled sleeves. Thick brown leather gauntlets reach her elbows, and she wears dark work trousers and scuffed black boots. A bandolier of eight short flare tubes with pink caps crosses her chest. She carries a launch staff taller than she is: a dull steel pole topped by a bundle of three short mortar tubes, with a flare burning between them. Flare pink (#FF5FA2) is her only bright color and appears on the burning tip and the tube caps. From above she reads as one long diagonal pole with a bright pink point, next to a round black puff of hair.

"That one was a warning. Mostly."

Pella's family fired the winter fair displays over the Varrow river for three generations. On the ninth night she was loading shells on the east bank when the hospital lights went out. The dead came down to the water toward the noise of her test shots, and she understood what that meant. She fired the whole show from the far end of the bridge. It took four hours. The streets behind her emptied, and Brontel brought 300 patients out through the gap.

She has been the crew's bait ever since. Ombru gives her magnesium from the steelworks, and she packs it into tubes on a staff cut from a street lamp. Nacreth complains that every flare warms up what she has just frozen, and then freezes the next crowd for her anyway.

Pella's mother drives the second bus. The two of them argue about fuse lengths on the radio until Torven asks for the channel back.

Synergy: Ask Nacreth to freeze a crowd, then drop Red sky on it.

### Flare volley

Fires flares at separate enemies. Each one bursts in an area. A second burst on the same enemy deals 30% damage.

Range 700. Area measures the blast radius.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2.5 | 3 | 24 | 95 |
| 2 | 2.3 | 4 | 26 | 100 |
| 3 | 2.1 | 5 | 28 | 105 |
| 4 | 1.9 | 6 | 30 | 110 |
| 5 | 1.7 | 7 | 32 | 115 |

Evolution, Magnesium rain: Every burst goes off twice, and you fire 1 more flare. Task: Catch 4 or more enemies with one Q, 30 times.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Double burst | 1 | 4 | 55 + 5L | Blast an area. Catching 4 or more enemies sets off a second blast. |
| E | Mine trail | 2 | 8 | 60 + 6L | Drop 6 mines along your path. Each explodes on touch or after 5 seconds. |
| F | Blast jump | 4 | 13 | 85 + 8L | Blast yourself 280 units back, throwing enemies you pass 150 toward your aim. |
| R | Red sky | 6 | 50 | 150 + 16L | Call 3 flare strikes on one area, 1 second apart. |

### Item sets

- Firestorm (Fuel can, Wide nozzle, Long fuse, Hollow points; 3 needed): Every 3rd kill explodes for 90 damage within 130 units.
- Quick cast (Battery pack, Extended magazine, Knee pads, Adrenaline shot; 3 needed): Every 4th Q, E or F has no cooldown.
- Big blast (Extra barrel, Weighted grip, Bounty poster, Ration box; 3 needed): Blasts that hit 5 or more enemies deal 30% more damage.

## Sivra

[Concept art](art/sivra.png)

Medic. Heal the team and root enemies.

A paramedic who fires a cure that heals people and dissolves the dead.

Sivra is a sturdy woman of about sixty with dark brown skin and silver hair pinned in a tight bun. She wears a dark navy paramedic uniform with pale gray reflective bands around the chest, upper arms and shins, blue nitrile gloves and black boots. A hard-shell medical pack as wide as her shoulders fills her back. It is solid medic green (#4CC46A) with a white plus sign the size of a dinner plate on the lid. A short stethoscope and trauma shears hang at her collar and belt. She carries a stubby single-barrel launcher in gunmetal gray, with a round drum that holds six glass vials of glowing green liquid. Green appears only on the pack and the vials. From above she reads as a dark figure under one big green square with a white plus.

"Hold still. This part stings."

Sivra was a paramedic for 31 years and came out of retirement to cover nights on ward 3. She was the one who wrote down that the first patient's pulse stopped at 02:10 and started again at 02:14. Ondrel told her the monitor was faulty. On the ninth night she locked the ward doors from the inside, sent eleven people down the laundry chute, and left with a cooler of samples that Nacreth had kept cold against orders.

In the hospital kitchen she found that a virus in the river water eats Mend. In a living wound it clears the rot and lets the skin close. In the dead it dissolves what holds them up. She brews it in stock pots on the lead bus and fires it in glass vials.

She keeps a list of everyone she could not save. Ombru burned them and said each name aloud, because she asked him to. Dorrum's son is on the first page.

Synergy: Put a Triage ring on a downed ally before you revive them.

### Phage vials

Fires vials at the nearest enemy. Each one splashes on contact.

Range 620. Area measures the splash radius.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.4 | 1 | 44 | 70 |
| 2 | 1.2 | 1 | 49 | 75 |
| 3 | 1.2 | 2 | 33 | 80 |
| 4 | 1 | 2 | 36 | 85 |
| 5 | 0.9 | 2 | 41 | 90 |

Evolution, Living cure: Each attack heals the weakest ally near the splash for 12. Task: Restore 3,000 HP to yourself or allies.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Patch up | 1 | 5 | none | Heal the weakest ally for 48 or more, doubled beside an XP orb. |
| E | Triage ring | 2 | 12 | 24 + 2L | For 4 seconds, a ring heals allies 30 a second and burns enemies. |
| F | Restraint net | 4 | 10 | 70 + 7L | Root enemies in front for 2 seconds and pull in loose pickups. |
| R | Mass dose | 6 | 55 | 260 + 26L | Heal allies for 180 or more and cut their cooldowns 20% for 8 seconds. |

### Item sets

- Lifeline (Trauma kit, Battery pack, Field radio, Ration box; 3 needed): Your heals also give a shield worth 50% of the amount.
- War medic (Extended magazine, Coolant lines, Hollow points, Salvage magnet; 3 needed): Allies you heal deal 15% more damage for 4 seconds.
- Guardian (Riot padding, Plate carrier, Running shoes, Adrenaline shot; 3 needed): Every 90 seconds, save an ally near you from a killing blow.

## Brontel

[Concept art](art/brontel.png)

Tank. Block hits and shield your team.

A bomb disposal officer who puts his suit and shield between the team and the dead.

Brontel is a very broad man sealed in a bomb disposal suit. Thick quilted padding in dark gunmetal gray covers his arms, chest and legs, with hard black plates over the chest, thighs and shins. A stiff padded collar flares up past his ears, and a domed black helmet with a wide clear visor sits inside it, showing light brown skin and a gray mustache. On his left arm he carries a flat ballistic shield that reaches from his chin to his shins. It is matte black steel with one narrow glass viewport, scraped edges and a solid police blue (#3F7DFF) band across its top third. His right fist holds a short steel ram. Blue appears only on the shield band and a small light on his helmet. From above he reads as a flat black and blue slab in front of a round padded body, wider than any other hero.

"Everyone through? I can wait."

Brontel ran the city police bomb squad, which was himself, one partner and a robot. When the hospital stopped answering on the ninth night, he had the only suit in Varrow that teeth could not get through, so he walked in. He walked in eleven times. On the last trip he held a stairwell door for twenty minutes while Pella's fireworks pulled the crowd to the river, and 300 patients went down the stairs behind him.

At Gate Six he stood next to Torven until the gate shut. The two men barely speak and always end up shoulder to shoulder.

An old blast took most of his hearing, so he watches hands and faces instead. He counts people onto the bus out loud, every time, and nobody drives until he reaches the number. Tullo kept his robot running for years on spare parts. Its tracks now move her heavy loader. He says it was always the braver partner.

Synergy: Cast Cover the team just before a wave closes around your allies.

### Breach shield

Bashes enemies in a half circle in front. Adds 0.6 damage for each point of armor.

Range 220. Area measures the arc reach.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.8 | 1 | 48 | 160 |
| 2 | 1.65 | 1 | 55 | 175 |
| 3 | 1.5 | 1 | 62 | 190 |
| 4 | 1.35 | 1 | 69 | 205 |
| 5 | 1.2 | 1 | 76 | 220 |

Evolution, Siege gate: Bash all around you, then again behind you for 50% damage. Task: Block 2,200 damage with shields you give.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Brace | 1 | 8 | none | Gain a shield for 4 seconds. Damage it blocks hits the attacker back. |
| E | Cover the team | 2 | 11 | 95 + 10L | Hit enemies around you and shield nearby allies for 90 or more. |
| F | Shield charge | 4 | 12 | 80 + 8L | Charge 330 units, carrying enemies with you and destroying spit in the way. |
| R | Hold the line | 6 | 55 | 310 + 32L | Slam, draw enemies to you, and cut allied damage taken 40% for 6 seconds. |

### Item sets

- Wall (Plate carrier, Riot padding, Ration box, Trauma kit; 3 needed): Allies within 300 units take 15% less damage.
- Spikes (Spiked guard, Whetstone, Wide nozzle, Fuel can; 3 needed): When hit, deal 150 damage within 220 units, once a second.
- Bodyguard (Battery pack, Running shoes, Field radio, Adrenaline shot; 3 needed): Allies within 320 units gain 50% of every shield you gain.

## Ombru

[Concept art](art/ombru.png)

Fighter. Burn everything that gets close.

A steelworks furnace hand who burns the dead at arm's length.

Ombru is a heavy, round-shouldered man in an aluminized furnace suit. The bright silver hooded coat falls to his shins and creases like foil, with soot stains at the hem, big silver mitts and black steel-toe boots. A flat rectangular window of dark glass fills the front of the hood. One fat gunmetal fuel cylinder stands upright on his back, and a braided hose runs from it to a thick belt. Twelve short steel nozzles stick out from that belt all the way around him, each with a small burning tip. His right hand holds a short burner lance with a wide flared mouth. Burner orange (#FF7A1A) is his only bright color and appears on the nozzle tips, the lance mouth and the reflection in the hood glass. From above he reads as a silver bell with a ring of orange flame at the waist.

"Stand back. Further."

Ombru tended the number two furnace at the Varrow steelworks for nineteen years. When the morgues filled up, the city asked the works for help, and he was the one who didn't say no. In the first week he learned that fire stops the dead and little else does. In the second he learned that they walk toward the heat. When the works fell on day 15, he opened the furnace doors, stood beside them in his silver suit, and let the dead walk in past him until the gas ran out.

He took the burner ring off a ladle heater and hung it on his belt. Before he burned the patients of ward 3, Sivra gave him their names. He can still say all 61.

He saves the magnesium scraps for Pella and has asked her twice to stop testing them near the fuel. After most runs he and Dorrum share one flask and very few words.

Synergy: Stand in a crowd that Nacreth is holding and let the burner run.

### Ring burner

Pulses fire all around you. Adds 1.5% of your maximum HP as damage.

Range 260. Area measures the pulse radius.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.6 | 1 | 24 | 175 |
| 2 | 1.45 | 1 | 28 | 195 |
| 3 | 1.3 | 1 | 32 | 215 |
| 4 | 1.15 | 1 | 36 | 235 |
| 5 | 1 | 1 | 40 | 260 |

Evolution, Blast furnace: Enemies the pulse kills explode for 60. HP bonus is 2.5%. Task: Kill 350 enemies within 200 units of you.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Vent heat | 1 | 4 | 45 + 4L | Burn enemies around you. Hitting 5 or more heals 2% of your HP. |
| E | Burning charge | 2 | 9 | 130 + 12L | Charge 320 units through enemies. 8% of your max HP adds to damage. |
| F | Burning ground | 4 | 13 | 32 + 3L | Set the ground on fire for 5 seconds. Charging across it resets Q. |
| R | Overheat | 6 | 48 | 65 + 7L | Release 6 fire pulses, 1 a second, that drag enemies 45 units closer. |

### Item sets

- Brawler (Whetstone, Plate carrier, Spiked guard, Trauma kit; 3 needed): Weapon attacks that hit 4 or more enemies heal 1.5% HP.
- Heavyweight (Ration box, Wide nozzle, Adrenaline shot, Battery pack; 3 needed): Class weapon hits add 2% of your maximum HP as damage.
- Momentum (Running shoes, Knee pads, Weighted grip, Fuel can; 3 needed): Your first weapon attack after a dodge deals 3 times the damage.

## Kestil

[Concept art](art/kestil.png)

Sword assassin. Dash in, cut, get out.

A bicycle courier who cuts safe routes through the dead with a one-edged sword.

Kestil is a slim, long-legged woman in her twenties with pale freckled skin and short copper hair showing under a hood. The hood belongs to a cropped courier jacket in solid signal red (#E23B3B), zipped to the chin, and red appears nowhere else. She wears black running tights with hard gray knee guards, worn gray running shoes and fingerless black gloves. A flat black messenger bag is strapped tight across her back. In her right hand she carries a sword as long as her leg: a straight, one-edged blade ground from a truck leaf spring, dark steel along the spine and bright silver along the cutting edge, with a grip of black tape and no guard. She holds it low and behind her as she runs. From above she reads as a small red hood with one long, thin, bright blade trailing at an angle.

"Keep up. I only carry one bag."

Kestil carried blood, keys and contracts across Varrow by bicycle, and she knew every alley wide enough for handlebars. The bike lasted until day 10. She has run the same routes on foot since then. She led nine groups of forty people from the hospital stop to Gate Six, and she was still on the road with the last one when Torven held the gate for her. He has never mentioned it. She mentions it every week.

Her sword is a leaf spring from a dead bus. Dorrum cut it free and Ombru tempered it in the last heat of the furnace. She goes for the tendons first, because the gel needs something to pull on.

Before each run she scouts the streets alone and chalks the corners for the buses, red for blocked and white for open. Twice now she has found chalk marks that are not hers. Someone else is running the city at night, and they are faster.

Synergy: Dash through a pack first. Allies on your trail move 25% faster.

### Spring blade

Slashes in a 100 degree arc in front. Extra cuts follow 0.12 seconds apart.

Range 190. Area measures the arc reach.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0.9 | 1 | 40 | 130 |
| 2 | 0.8 | 1 | 46 | 145 |
| 3 | 0.8 | 2 | 32 | 160 |
| 4 | 0.7 | 2 | 36 | 175 |
| 5 | 0.65 | 2 | 40 | 190 |

Evolution, Wind cutter: Every cut throws a slash 220 units forward for half damage. Task: Kill 370 enemies within 1.5 seconds of a dash.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Running slash | 1 | 4 | 55 + 5L | Slash in front. After running 750 units, the slash becomes a full spin. |
| E | Dash cut | 2 | 6 | 150 + 16L | Dash 350 units unharmed, leaving a 3-second trail that speeds allies by 25%. |
| F | Cut back | 4 | 10 | 100 + 10L | Within 3 seconds of E, cut your way back to where it started. |
| R | Five cuts | 6 | 42 | 105 + 11L | Cut everything within 290 units 5 times in 1.5 seconds while untouchable. |

### Item sets

- Executioner (Steel core rounds, Weighted grip, Whetstone, Knee pads; 3 needed): Critical kills cut Q and dodge cooldowns by 1 second.
- Hit and run (Running shoes, Battery pack, Hollow points, Salvage magnet; 3 needed): +1% damage per 10 move speed above 450, up to 40%.
- Bleed out (Fuel can, Extended magazine, Adrenaline shot, Coolant lines; 3 needed): Weapon hits bleed for 30 damage a second for 3 seconds.

## Dorrum

[Concept art](art/dorrum.png)

Hammer fighter. Knock crowds into walls.

A demolition foreman who drops walls and crowds with a hammer cut from railway rail.

Dorrum is a tall, wide man in his sixties with weathered pale skin, a shaved head and a thick gray beard tied in one short braid. He wears a demolition vest in solid safety yellow (#F5C518) with two flat gray reflective bands across the back and front, over a brown canvas work jacket with the sleeves cut off at the elbow. His forearms are bare and scarred. Tan work trousers with black knee pads, a heavy tool belt and brown steel-toe boots finish the outfit. He carries a hammer almost as tall as he is: a steel pipe with a head cut from railway rail, so the head has a clear I shape. The rail is rust brown with two bright worn faces. He rests it on his right shoulder. Yellow appears only on the vest. From above he reads as a wide yellow rectangle with two gray stripes and a rusty I-shaped block behind one shoulder.

"Mind the backswing."

Dorrum took down buildings for forty years and never hurt a passer-by. He was foreman on the rail tunnel under Varrow when the roof came in. The inquiry had just cleared him when there was nobody left to hold an inquiry. The tunnel crushed 61 people, and one of them was his son Ivo. The doctors had nothing else to offer, so Ivo signed for Mend. He walked again for nine days.

Dorrum's hammer is a length of that tunnel's rail welded to a pipe. He drops stairwells and walls to steer the dead, and he can tell you to the brick which way a house will fall.

Sivra told him the truth about ward 3 when Ondrel would not, and he will walk through any door she points at. He calls Kestil "the kid" and checks her blade for cracks every night. He believes that part of Ivo is in the Hive Mother. The crew lets him have the last swing.

Synergy: Push a wave away from a revive, then pin it against a wall.

### Rail hammer

Swings in a 150 degree arc in front and knocks enemies back 75 units.

Range 300. Area measures the arc reach.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2.2 | 1 | 92 | 210 |
| 2 | 2 | 1 | 102 | 230 |
| 3 | 1.8 | 1 | 112 | 250 |
| 4 | 1.6 | 1 | 122 | 275 |
| 5 | 1.4 | 1 | 132 | 300 |

Evolution, Aftershock: Every swing sends a second wave for 75 damage. Task: Hit 3 or more enemies with one hammer swing, 60 times.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Wall slam | 1 | 5 | 70 + 7L | Push enemies 260 units. Hitting a wall stuns them and hurts them again. |
| E | Full swing | 2 | 9 | 180 + 19L | Spin once, stunning enemies for 0.8 seconds and pushing them 240 units away. |
| F | Tow cable | 4 | 11 | 90 + 9L | Hook the first enemy within 580 units and drag it through the crowd. |
| R | Bring it down | 6 | 52 | 440 + 45L | Slam ahead, stunning enemies for 2 seconds and pushing them 150 units away. |

### Item sets

- Brawler (Whetstone, Plate carrier, Spiked guard, Trauma kit; 3 needed): Weapon attacks that hit 4 or more enemies heal 1.5% HP.
- Heavyweight (Ration box, Wide nozzle, Adrenaline shot, Battery pack; 3 needed): Class weapon hits add 2% of your maximum HP as damage.
- Momentum (Running shoes, Knee pads, Weighted grip, Fuel can; 3 needed): Your first weapon attack after a dodge deals 3 times the damage.

## Veskir

[Concept art](art/veskir.png)

Archer. Line up enemies and pierce them.

A wildlife ranger who puts one quiet arrow through a whole line of the dead.

Veskir is a tall, narrow woman in her forties with very dark skin and long tight braids tied at the nape. She wears a waxed rain poncho in charcoal gray, cut as a sharp triangle that ends at her hips, with the hood down and a thin line of violet lining along its edge. Under it are gray-green field trousers and tall laced brown boots. A black guard covers her left forearm and a leather tab covers two fingers of her right hand. She holds a compound bow nearly as wide as she is tall, with matte black limbs, a round cam at each tip and a small sight above the grip. A hip quiver holds ten arrows with bright violet (#A77BFF) vanes. Violet appears only on the vanes and the poncho lining. From above she reads as a dark triangle crossed by one wide, level bow.

"Allow two degrees for wind."

Veskir was the ranger for the pine woods above the Hask farm. Two years before the outbreak she reported deer that had been dead for days and were still standing at the tree line. She sent photographs, soil samples and a map. Ondrel Medical bought the land the next month and thanked her for the tip. She has read that letter aloud to the crew exactly once.

She shoots a bow because sound brings the dead, and because an arrow can be pulled out and used again. She picks the toughest body in a crowd, marks it, and leaves the rest of the crew to break it.

The Ondrel driver who collected her soil samples was Nacreth. Neither knew the other's name until they met on the lead bus, and it took them a month to share a watch. Now they hunt together. Nacreth stops a crowd in a line, and Veskir puts one arrow through it. She is also teaching Kestil to read tracks.

Synergy: Mark a brute or the boss so the whole team deals 15% more damage to it.

### Compound bow

Fires an arrow that passes through up to 4 enemies in a line.

Range 1050. Area measures the line width.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.6 | 1 | 75 | 36 |
| 2 | 1.45 | 1 | 84 | 40 |
| 3 | 1.3 | 1 | 93 | 44 |
| 4 | 1.15 | 1 | 102 | 48 |
| 5 | 1 | 1 | 111 | 52 |

Evolution, True flight: Arrows pierce everything. Every 3rd arrow is a critical hit. Task: Hit 3 or more enemies with one arrow, 140 times.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Steady shot | 1 | 5 | 85 + 9L | After 0.7 seconds, pierce a line. Standing still adds 25% crit chance. |
| E | Marking arrow | 2 | 10 | 155 + 17L | Pierce a line. The first enemy hit takes 15% more damage for 5 seconds. |
| F | Second bow | 4 | 12 | 95 + 9L | Place a second bow for 4 seconds. It copies your next arrow once. |
| R | Clear the lane | 6 | 48 | 470 + 48L | Aim for 1 second, then pierce every enemy in a 1,400-unit line. |

### Item sets

- Long sight (Long scope, Steel core rounds, Weighted grip, Extra barrel; 3 needed): +2% damage per 50 units to the target, up to 30%.
- Suppression (Extended magazine, Coolant lines, Stun charges, Hollow points; 3 needed): Weapon hits slow by 15%. Slowed enemies take 20% more damage.
- Field command (Field radio, Running shoes, Plate carrier, Bounty poster; 3 needed): You and allies within 350 units attack 12% faster.

## Nacreth

[Concept art](art/nacreth.png)

Controller. Freeze crowds so others can shoot.

A cold-chain technician who freezes the dead with lab coolant.

Nacreth is a slight woman of about forty with light olive skin and a blunt black bob cut level with her chin. She wears a cold-store parka in off-white quilted fabric that reaches her knees, with a thick gray fleece collar, over dark slate bib trousers, heavy gray gloves and pale rubber boots. On her back sits one big round steel flask, wide as her torso and shaped like a milk can lying lid out. White frost covers its lower half and a ring of ice cyan (#6FE0FF) light circles the lid. A thick gray hose runs from the flask to a stubby launcher with a wide square mouth, held in both hands with a cyan canister loaded. A steel cable reel is clipped to her belt. Cyan appears only on the flask ring and the canisters. From above she reads as a white figure under one large steel circle ringed in cyan.

"We have a moment. Use it."

Nacreth ran the cold chain for Ondrel Medical. Every vial of Mend left the lab in her flasks at minus seventy degrees. She was told it was a skin gel. She noticed that vials which warmed up early kept moving inside the glass, wrote three reports about it, and kept the copies. On day 8 Sivra called to ask what the gel did when a patient died. Nacreth looked into the freezer, then drove to the hospital with every cooler she had.

Cold is the one thing Mend can't work through. It stiffens, and then it cracks. She rebuilt a transport flask so that it fires canisters of coolant. In the first week she lost two people on a floor she could not get back across, so she now runs a cable from her belt to safe ground. Tullo built the reel.

Ondrel's recovery teams still call her by her staff number and ask for the reports. Veskir has a better idea about who should read them.

Synergy: Hold a tight pack in Cold sink while Pella calls Red sky.

### Cryo canisters

Lobs canisters at separate enemies. Each one splashes and slows by 25% for 1.5 seconds.

Range 650. Area measures the splash radius.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.7 | 1 | 48 | 100 |
| 2 | 1.55 | 2 | 50 | 105 |
| 3 | 1.4 | 2 | 54 | 110 |
| 4 | 1.25 | 3 | 58 | 115 |
| 5 | 1.1 | 3 | 62 | 120 |

Evolution, Black ice: Each splash leaves ice for 2 seconds, dealing 18 a second. Task: Kill 420 slowed or stunned enemies.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Freeze line | 1 | 5 | 40 + 4L | Hit a line 3 times. The third hit stuns for 1 second. |
| E | Cold sink | 2 | 10 | 45 + 5L | For 3 seconds, drag enemies 70 units toward the center each second. |
| F | Safety line | 4 | 15 | none | Return to your spot 3 seconds ago and regain half the HP lost. |
| R | Deep freeze | 6 | 55 | 340 + 36L | Freeze enemies within 440 units for 3 seconds, then shatter them for damage. |

### Item sets

- Deep cold (Coolant lines, Long fuse, Wide nozzle, Trauma kit; 3 needed): Enemies you slow or stun take 15% more damage from everyone.
- Shatter (Stun charges, Weighted grip, Steel core rounds, Hollow points; 3 needed): Stunned enemies you kill explode for 110 damage.
- Time thief (Battery pack, Knee pads, Salvage magnet, Field radio; 3 needed): Stunning an enemy cuts cooldowns by 0.1 seconds, 2 at most.

## Tullo

[Concept art](art/tullo.png)

Summoner. Your robots fight while you move.

A warehouse mechanic whose picking robots now grab the dead.

Tullo is a short, quick woman of twenty-two with light freckled skin and two stubby red plaits. She wears a round safety helmet in bright lime (#B6E03A) with a white headlamp, and lime appears nowhere else on her. Her gray warehouse coverall has rolled sleeves, black elbow and knee pads and a black tool belt with four square pouches. A flat black remote control the size of a lunch tray hangs from a chest harness, with two sticks and a small screen. Two thin black antennas rise from the harness behind her shoulders and end in small balls. Her right hand holds a long steel grabber pole with a two-jaw clamp. From above she reads as a round lime helmet between two thin antennas, with a flat black tray in front. Do not paint any robots on her sheet, because the game draws them as separate sprites.

"No, that bolt was important."

Tullo fixed the picking robots at a parcel warehouse on the Varrow ring road. There were forty of them, flat machines with one clamp each, built to find a box and not let go. She was on the night shift when the dead came through the loading doors. The robots had been told to clear the floor, so they cleared it. By morning she had changed what counted as a box, and six of them followed her out.

She had looked after Brontel's bomb robot for years, for cash and for fun, and he came to find her before anyone else did. She has since built Nacreth's cable reel, the pump on Ombru's burner and the door motors on all four buses. She keeps a list of who owes her bolts.

At twenty-two she is the youngest on the crew. Torven gives her the safest position in every plan. She leaves it every time, because her robots can't see around corners. Each one has a name, and she won't tell anyone what the names are.

Synergy: Collect far XP while the team holds a circle. Your robots cover you.

### Picker robots

Each robot rushes one enemy within range, clamps it and returns.

Range 520. Area measures the bite radius.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1.6 | 2 | 25 | 45 |
| 2 | 1.45 | 2 | 30 | 50 |
| 3 | 1.4 | 3 | 28 | 55 |
| 4 | 1.25 | 3 | 32 | 60 |
| 5 | 1.2 | 4 | 31 | 65 |

Evolution, Breaker robots: Every 2nd clamp hits the same enemy again for 18. Task: Get 200 kills with your robots.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Magnet sweep | 1 | 4 | 35 + 3L | Pull in XP orbs and hit enemies. Heal 12 per orb, up to 5. |
| E | Homing beacon | 2 | 9 | 55 + 6L | Place a beacon that lures enemies for 3 seconds and blasts each second. |
| F | Send the crew | 4 | 12 | 85 + 8L | Send every robot 550 units ahead. Each one hits the whole line once. |
| R | Heavy loader | 6 | 50 | 55 + 6L | Call a heavy loader for 8 seconds. It hunts enemies and slams around itself. |

### Item sets

- Full crew (Extra barrel, Extended magazine, Hollow points, Stun charges; 3 needed): +2 robots.
- Explosive crew (Fuel can, Wide nozzle, Long fuse, Bounty poster; 3 needed): Every 4th robot hit explodes for 120 damage.
- Handler (Salvage magnet, Running shoes, Riot padding, Trauma kit; 3 needed): Take 3% less damage per robot, up to 20%.

## Torven

[Concept art](art/torven.png)

Rifleman. Slow the horde and hold range.

A veteran of a special forces bioterror response unit, Torven holds the quarantine line while his team evacuates survivors.

Torven always wears a ballistic helmet with an NVG mount, side rails and a headset. Smoked goggles and a black balaclava hide his face. A gray wolf patch marks the shoulder of his dark olive jacket. A plate carrier with magazine pouches and a chest radio fits his broad frame. He wears tactical gloves, a thigh holster, knee pads and combat boots and carries a suppressed M4-style carbine in desert MultiCam.

"Keep talking. I can find you by your voice."

Torven served twelve years in a special forces bioterror response unit. On day 12 his section of eight reached Gate Six with one order, to close it at 18:00. At 18:00 there were still 900 people on the road. Torven kept the gate open for 41 minutes. Brontel stood in the gap beside him with a police shield, and Kestil ran the last group in with the dead one street behind her.

Five of his section died in those 41 minutes, and two went missing. The Cordon charged him for the delay and never found the time to arrest him.

The gray wolf patch was the section's own, and he is the one left to wear it. He took his rifle and his radio to Line Nine, where he plans every run and talks the crew through it. He still leaves the old channel open. Twice, at night, someone on it has answered with the section's wolf call. He has told only Sivra.

Synergy: Flash the crowd around a downed keeper, then call the pack to cover the revive.

### Vanguard Carbine

Fire full auto. Each round stops at the first foe hit.

Range 780. Area measures the round width.

| Level | Cooldown | Count | Damage | Area |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0.2 | 1 | 7 | 16 |
| 2 | 0.18 | 1 | 9 | 16 |
| 3 | 0.16 | 1 | 11 | 16 |
| 4 | 0.14 | 1 | 13 | 16 |
| 5 | 0.12 | 1 | 15 | 16 |

Evolution, Hard target: Rounds pierce up to 3 enemies that are already slowed. Task: Kill 400 enemies from more than 350 units away.

### Abilities

| Key | Name | Unlocks at level | Cooldown | Damage | Effect |
| --- | --- | ---: | ---: | --- | --- |
| Q | Pinning fire | 1 | 4 | 20 + 2L | Fire three volleys, slowing enemies 35% and bosses 10%. |
| E | Fog flash | 2 | 10 | 65 + 6L | Throw a flashbang that damages and stuns enemies. |
| F | Covering fire | 4 | 14 | 36 + 4L | Fire every half-second while strafing at full speed. |
| R | Wolf call | 6 | 55 | none | Allies take 25% less damage. Carbine hits apply Pinning fire's slow. |

### Item sets

- Long sight (Long scope, Steel core rounds, Weighted grip, Extra barrel; 3 needed): +2% damage per 50 units to the target, up to 30%.
- Suppression (Extended magazine, Coolant lines, Stun charges, Hollow points; 3 needed): Weapon hits slow by 15%. Slowed enemies take 20% more damage.
- Field command (Field radio, Running shoes, Plate carrier, Bounty poster; 3 needed): You and allies within 350 units attack 12% faster.
