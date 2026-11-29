# Bhasma (ಭಸ್ಮ)

A souls-like set in ancient Karnataka that runs in the browser. Thirteen levels in three acts: from the Tulunadu coast
up the Ghats, across the Deccan, and to a summit above the clouds. About 10 minutes each on a first run; the start
menu lets you begin at any of them, and the browser remembers how far you have come. Everything in it is procedural
(geometry, textures, animation, sound): there are no asset files. The story is in [STORY.md](STORY.md).

**Play it in the browser: https://abhishekraok.github.io/bhasma/** (desktop Chrome or Edge, with keyboard and mouse
or an Xbox controller; add `?q=low` on a weak GPU).

![Level 7, Chamundi Hill: the player at the foot of a lamp-lit stair, a foe on either side](docs/img/chamundi-hill.jpg)

To run it on your own machine, see the controls or work on the code: [DEVELOPMENT.md](DEVELOPMENT.md). To send a
change: [CONTRIBUTING.md](CONTRIBUTING.md).

## What is in it

- Stamina-bound combat: light and heavy attacks that chain into each other (light·light·light, light·light·heavy
  finisher, heavy·light·light), running thrust, roll with i-frames, backstep, shield block and guard break, a shield parry that throws an ordinary foe open for a riposte (not bosses, heavies or boars),
  input buffering, lock-on, soft aim assist, hit-stop, camera shake, weapon trails, controller rumble.
- Seven enemy types in the first act (Preta, Preta archer, Dvārapāla with a shield you must break or flank, Piśāca,
  Gadādhara, from level 2 the spear-carrying Śūlin, and from level 3 the wild boar, whose charge no shield stops:
  roll aside, or lead it into a tree), and more later: a piśāca that lies flat in tall grass, the host's soldiers
  in formation, wall archers nobody can reach, dust that stands up and walks.
- A boss per level, and from level 3 on each one has a rule of its own to learn.
- Nowhere is closed off by an invisible wall alone: where you cannot go there is a fence, a rail, rock or brush.
- Three homa fires per level (checkpoints). Resting refills tirtha and respawns enemies. Tejas from kills is dropped on death and can be
  reclaimed; offer it at a lit homa fire to grow stronger.
- Everything is procedural: geometry, textures, animation (pose keys + IK) and audio (WebAudio synthesis). No asset files.
- Rendering (WebGL2): about 120k instanced grass tufts that sway and part around you, ray-marched volumetric moonlight
  through the shadow map plus glow around fires, ground-truth ambient occlusion, a planar-reflective water film in the
  sanctum, a 4096 moon shadow map and cube shadows from the nearest fire. Add `?q=low` to the URL to switch the heavy
  passes off; a governor lowers the render resolution by itself if the frame rate falls under about 50 fps.

## The levels

Every level ends in a boss. This list names all thirteen and says how each fight works: skip it to meet them in play.

**Act one: the coast**

1. **The Sunken Kalyani.** You wake on a cremation ground by the sea, kindle homa fires as checkpoints, fight up
   a banyan path past the serpent stones and through a ruined laterite temple forecourt, descend a kalyani
   (stepped temple tank) and face Dhūmrākṣa, the Smoke-Eyed, a rakshasa in a Yakshagana demon-king's crown.
2. **Kroda's Hill.** Across flooded paddy fields on their bunds, through a guthu manor built round a court open to
   the sky, up the hill stair under archers, to the sage's penance ground and Triśiras, the Three-Headed: a
   trident's reach, three thrusts for three heads, and bolts out of a clear sky once he is half dead.
3. **The God's Forest.** Up a ghat trail through Western Ghats rainforest, past a hunters' shelf, across a pool
   under a waterfall, to a spirit grove with its boar stone, and into the wallow where the grove's keeper sleeps:
   Bhūdāra, the Earth-Render, a boar the size of a hut with Khara's ash burning in its hide. It cannot stop once
   it runs; make it run into the trees. Wild boars on the trail teach the same lesson at a smaller size.

**Act two: Mahiṣa**

4. **Kodachadri.** The bare peak above the forest: wind-bent gold grass, a narrow spine over a sea of cloud, an
   iron pillar against the moon. Kamhāsura, the Mute, makes no sound at all; you read the ash lines on his body.
5. **Yana.** Black limestone spires, a cave, a bowl of ash between two crags. Bhasmāsura's touch burns anything
   to ash. Roll into it, and his hand comes down on his own head.
6. **The War Camp.** Mahiṣa's host camped on the plateau's rim, tents to the horizon. Two generals on one bar:
   Cikṣura with the bow, then sword and shield, and after him Cāmara on a war elephant that cannot turn once it runs.
7. **Chamundi Hill.** A thousand steps up a granite hill, past a stone bull at rest. Mahiṣāsura has five bodies
   in one fight: buffalo, lion, the king himself, elephant, and the buffalo again.

**Act three: the twin kings**

8. **Badami.** A gorge of red sandstone round a jade lake. Caṇḍa and Muṇḍa fight together and take turns pressing;
   when one falls the other takes up his rage, and which falls first is yours to choose.
9. **Banashankari.** A forest a hundred years without rain, where a fire gives back little tirtha and water has to
   be found. Durgama holds the rain; when he falls, it comes.
10. **Hampi.** Boulder hills on the Tungabhadra. Every drop of Raktabīja's blood that reaches rock grows another of
    him, and blood that falls in water grows nothing: fight him in the river.
11. **Kateel.** Back on the coast in the monsoon, across a river in spate on bamboo bridges. Nothing on two legs or
    four can kill Aruṇa. Bees have six: lead him into the hives round his rock.
12. **The Fort.** Gate inside gate under a storm that never leaves it. Niśumbha, the younger king, is struck down,
    and gets up.
13. **The Summit.** Out of the cloud and along a knife ridge while the east lightens. Śumbha goes through his
    weapons one after another, then the summit tears loose and rises. When he falls, the sun comes up.

The first act's frame is the sthala purana of Shankaranarayana: the sage Kroda's penance while the demons Khara and
Ratta held the land. Its bosses are of Khara's host; Khara and Ratta themselves are left for Shankara and Narayana.
The third level borrows from the daiva country of Tulunadu, where a forest belongs to the spirit that keeps it and
the boar is that spirit's animal. The keeper there is the game's own invention, not any worshipped daiva.

The whole game follows the Devi Mahatmya, the Goddess's war on the asura kings: Khara holds the coast for those
kings, and you are one of her troops. She is never shown. Levels 4, 5, 9 and 11 take their demons from legends of
the places themselves. Three people from the text's own frame (a king who lost his kingdom, a merchant cast out by
his family, and the sage who tells them the tale) sit at a fire in each level and speak when you come to them.

## Licence

[MIT](LICENSE). The fonts (Eczar, Rozha One, Noto Serif Kannada) come from npm under the SIL Open Font License.
