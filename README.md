# Bhasma (ಭಸ್ಮ)

A souls-like set in ancient Karnataka that runs in the browser. Thirteen levels in three acts: from the Tulunadu coast
up the Ghats, across the Deccan, and to a city on the clouds. About 10 minutes each on a first run; the start
menu lets you begin at any of them and has a Hard setting for a second run, and the browser remembers how far you
have come. Everything in it is procedural (geometry, textures, animation, sound): there are no asset files. The story
is in [STORY.md](STORY.md).

**Play it in the browser: https://abhishekraok.github.io/bhasma/** (desktop Chrome or Edge, with keyboard and mouse
or an Xbox controller; add `?q=low` on a weak GPU).

![Wearing a red and gold Yakshagana crown, Dhūmrākṣa swings his sword into the player’s shield in the Sunken Kalyani](docs/img/dhumraksha.jpg)

To run it on your own machine, see the controls or work on the code: [DEVELOPMENT.md](DEVELOPMENT.md). To send a
change: [CONTRIBUTING.md](CONTRIBUTING.md).

## What is in it

- Stamina-bound combat: light and heavy attacks that chain into each other (light·light·light, light·light·heavy
  finisher, heavy·light·light), a heavy held to charge, running thrust, roll with i-frames, backstep, shield block and guard break, a shield parry that throws an ordinary foe open for a riposte (not bosses, heavies or boars),
  input buffering, lock-on, soft aim assist, hit-stop, camera shake, weapon trails, controller rumble.
- Seven enemy types in the first act (Preta, Preta archer, Dvārapāla with a shield you must break or flank, Piśāca,
  Gadādhara, from level 2 the spear-carrying Śūlin, and from level 3 the wild boar, whose charge no shield stops:
  roll aside, or lead it into a tree), and more later: a piśāca that lies flat in tall grass, the host's soldiers
  in formation, wall archers nobody can reach, dust that stands up and walks.
- A boss per level, and from level 3 on each one has a rule of its own to learn.
- Nowhere is closed off by an invisible wall alone: where you cannot go there is a fence, a rail, rock or brush.
- Three homa fires per level (checkpoints). Resting refills tirtha and respawns enemies. Tejas from kills is dropped on death and can be
  reclaimed; offer it at a lit homa fire to grow stronger.
- Everything is procedural: geometry, textures, animation (pose keys + IK) and audio (WebAudio synthesis). The only
  asset files are the recorded voices of the people at the fires.
- Rendering (WebGL2): about 120k instanced grass tufts that sway and part around you, ray-marched volumetric moonlight
  through the shadow map plus glow around fires, ground-truth ambient occlusion, a planar-reflective water film in the
  sanctum, a 4096 moon shadow map and cube shadows from the nearest fire. Add `?q=low` to the URL to switch the heavy
  passes off; a governor lowers the render resolution by itself if the frame rate falls under about 50 fps.

## The levels

![Six of the thirteen places: a grass ridge above the cloud, a camp of tents at dusk, a red gateway on a lake, a forest in
orange haze, a river in mist, and a bamboo bridge in monsoon rain](docs/img/places.jpg)

*Kodachadri · the War Camp · Badami · Banashankari · Hampi · Kateel*

Three acts: the coast (levels 1 to 3), Mahiṣa (4 to 7) and the twin kings (8 to 13). Each line is the place, then its
boss.

1. **The Sunken Kalyani.** A cremation ground by the sea and a stepped temple tank; Dhūmrākṣa, the Smoke-Eyed.
2. **Kroda's Hill.** Paddy fields, a manor and a hill stair; Triśiras, the Three-Headed, with a thrust for each head.
3. **The God's Forest.** Ghat rainforest and a spirit grove; Bhūdāra, a boar that cannot stop once it runs.
4. **Kodachadri.** A bare grass peak over a sea of cloud; Kamhāsura, the Mute, who makes no sound at all.
5. **Yana.** Black limestone spires; Bhasmāsura, whose touch burns anything to ash, his own head included.
6. **The War Camp.** Mahiṣa's host on the plateau's rim; two generals, Cikṣura and then Cāmara on a war elephant.
7. **Chamundi Hill.** A thousand steps up a granite hill; Mahiṣāsura, five bodies in one fight.
8. **Badami.** A red sandstone gorge round a jade lake; Caṇḍa and Muṇḍa together, and you choose which falls first.
9. **Banashankari.** A forest a hundred years without rain, where healing is scarce; Durgama, who holds the rain.
10. **Hampi.** Boulder hills on the Tungabhadra; Raktabīja, whose every drop of blood on rock grows another of him.
11. **Kateel.** A river in spate on the monsoon coast; Aruṇa, whom nothing on two legs or four can kill.
12. **The Fort.** Gate inside gate under a storm; Niśumbha, the younger king, who is struck down and gets up.
13. **Amaravati.** The city of the gods on the cloud at first light, the land far below; Śumbha, and the last duel.

The first act's frame is the sthala purana of Shankaranarayana: the sage Kroda's penance while the demons Khara and
Ratta held the land. Its bosses are of Khara's host; Khara and Ratta themselves are left for Shankara and Narayana.
The third level borrows from the daiva country of Tulunadu, where a forest belongs to the spirit that keeps it and
the boar is that spirit's animal. The keeper there is the game's own invention, not any worshipped daiva.

The whole game follows the Devi Mahatmya, the Goddess's war on the asura kings: Khara holds the coast for those
kings, and you are one of her troops. She is never shown. Levels 4, 5, 9 and 11 take their demons from legends of
the places themselves. Three people from the text's own frame (a king who lost his kingdom, a merchant cast out by
his family, and the sage who tells them the tale) sit at a fire in each level and speak, aloud, when you come to them.

## Licence

[MIT](LICENSE). The fonts (Eczar, Rozha One, Noto Serif Kannada) come from npm under the SIL Open Font License.
