# Bhasma: the story

One story runs under every level: the **Devi Mahatmya**, the Goddess's war on the asura kings (Markandeya Purana,
cantos 81 to 93), told through places in Karnataka. Chosen 2026-11-21. All thirteen levels are built; the table
is the plan they were built to, and "As built" below lists where a level departs from it.

| # | Place | Boss | What the source gives the fight | From |
|---|---|---|---|---|
| 1 | Cremation ground and stepped tank on the coast | Dhūmrākṣa, the Smoke-Eyed | Built. In the text one sound from her burns him to ash (*bhasma*) | the text, as Dhūmralocana |
| 2 | Kroda's hill above the paddy fields | Triśiras, the Three-Headed | Built | Ramayana; the hill is from the Shankaranarayana legend |
| 3 | Ghat rainforest and a spirit grove | Bhūdāra, a giant boar | Built. It cannot stop once it runs | invented |
| 4 | Kodachadri, the grass peak above Kollur | Kamhāsura, the Mute | Struck dumb before he could ask his boon: a boss with no sound cues | Kollur legend |
| 5 | Yana: black limestone spires and caves | Bhasmāsura | His touch turns anything to ash, and he dies with his own hand on his own head: a grab to turn back on him | Yana legend |
| 6 | A war camp at the edge of the plateau | Cikṣura, then Cāmara | Cikṣura: arrows from a chariot, then sword and shield, then a thrown pike. Cāmara fights from an elephant, and her lion kills him | the text |
| 7 | Chamundi hill, Mysuru | Mahiṣāsura | Five bodies in one fight: buffalo, lion, swordsman, elephant, buffalo again. He dies half out of the buffalo's mouth | the text |
| 8 | Badami: red sandstone gorge, rock-cut shrines, a lake | Caṇḍa and Muṇḍa | A two-boss fight | the text |
| 9 | Banashankari forest in a hundred-year drought | Durgama | The drought: a level where healing is scarce | foretold in the text; Banashankari legend |
| 10 | Hampi: boulder hills on the Tungabhadra | Raktabīja | Every drop of his blood that reaches the ground grows another of him | the text |
| 11 | A rock in the Nandini river, Kateel | Aruṇa | Nothing two-legged or four-legged can kill him. Bees do: you bring him to the hive rock | foretold in the text; Kateel legend |
| 12 | A fort on the high ridge of the Ghats | Niśumbha | The younger king. Struck down, he rises and fights on | the text |
| 13 | Amaravati, the city of the gods on the cloud | Śumbha | The last duel leaves the ground and is fought in the sky | the text |

## What the story is

- The asura kings hold the three worlds. Their hosts hold the land, and the homa fires are out.
- The Goddess is made of *tejas*: the light each god gave up, "gathering into one". Tejas is also what the fallen
  drop in the game and what you offer at the fires. So lighting fires and making offerings is the plot: you are
  gathering what she is made from.
- You are one of her troops. In the text they come into being from her breath as she fights. You burned once on the
  cremation ground of level 1, and you re-form from ash each time you die. You have no name.
- She is never shown and never played. She is heard (bells, her lion) and seen only in what happens to the kings.

## Three acts

1. **The coast** (levels 1 to 3, built). Khara and Ratta hold Tulunadu for the kings. You relight the fires below
   Kroda's hill and quiet the forest behind it.
2. **Mahisha** (4 to 7). Up the Ghats and on to the plateau, through his generals, to the hill that carries his name.
3. **Shumbha and Nishumbha** (8 to 13). North across the Deccan, through the generals the twin kings send one after
   another, to the kings themselves.

The text has an earlier act, Madhu and Kaitabha on the waters before the world. It is told at a fire (level 10), not played.

## People at the fires

Three people from the text's own frame, built in `src/people.js`: a **king who lost his kingdom** (Suratha), a
**merchant cast out by his family** (Samadhi), and the **sage** who tells them the tale (Medhas). One meeting a
level: they sit by one of its fires once you have lit it, and each time you come to them one says one line.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Who | king | merchant | both | sage | merchant | king | sage | both | merchant | sage | king | merchant | all three |

The king and the merchant carry one question up the Ghats (why do we love what threw us out?), find the sage at
level 4, and hear the Goddess's stories from him: what tejas is (4), Mahisha (7), and the act the game does not
play, Madhu and Kaitabha on the waters (10). At the last fire each says what he will ask her for: the king his
kingdom back, the merchant nothing to hold. After Shumbha falls they speak once more, in daylight.

## Rules for every level

1. The Goddess is never shown or played.
2. Real shrines are not copied. Places are landscapes (a peak, a gorge, a river rock) with shrines of no particular temple.
3. A boss comes from the text or from the place's own legend. Anything invented is labelled invented, as Bhūdāra is.
4. Kings are great and tragic, never grotesque. Mahisha above all: some groups in Mysuru honour him as a just king.
5. The story is told on the cards that already exist (level intro and ending), in hints, and by the people at the
   fires. No cutscenes. Only the people are voiced: cards, hints and cues are read, not heard.
6. The game is in English script. Kannada appears only on the title screen and on each level's two cards (its card
   in the level list and its ending), always beside the English, so a player who cannot read Kannada misses nothing.
   Banners, area names, boss bars and menus are English only. Proper nouns are Kannada and Sanskrit names written in
   English letters.
7. The sources are where ideas come from, not a rule to check against. A fight is built for play first.
8. In the game's text, asura names carry their marks as on the boss bar (Mahiṣa, Śumbha, Aruṇa); gods and places stay
   in plain English spelling (Vishnu, Hampi).

## Levels 1 to 3

Their text carries the story; nothing else in them changed. Level 1's intro says whom Khara serves and whose breath
raised you, the three endings point on to the kings and to Mahisha, a hint at level 1's second fire says what tejas
is, and the line shown at each offering says where it goes. Dhūmrākṣa is Shumbha's general in the text; here he is the one sent ahead to the
coast. Triśiras and the Khara and Ratta frame stay as the coast's own.

## As built

Each level from 4 on is a pack in `src/l<N>/`. Where one departs from the table or adds to it:

- **4 Kodachadri:** Kamhāsura makes no sound of any kind; ash lines on his body glow before each blow, and in his
  second half he steps into the cloud and comes out behind you. A new foe lies flat in the tall grass.
- **5 Yana:** the touch takes three quarters of your health and no shield turns it. Roll into it and his hand lands
  on his own head. He always ends by his own hand.
- **6 The War Camp:** Cikṣura fights on foot (the text gives him a chariot; parked chariots dress the camp). The
  elephant is the boss body and Cāmara falls with it; a lion is heard at the end, never seen.
- **7 Chamundi Hill:** one bar in five parts. He dies risen half out of the buffalo's shoulders, sword up, not kneeling.
- **8 Badami:** the two take turns pressing and never strike at once. Which falls first changes the rest of the fight.
  The ending names her Cāmuṇḍā for the two who fell.
- **9 Banashankari:** a fire gives back at most two mouthfuls of tirtha, two seeps give two more each, and a death
  never leaves you drier than the try before. You arrive with four of six. Each time his stance breaks one of the
  four Vedas goes free and the weather turns; when he falls it rains and your tirtha is full.
- **10 Hampi:** blood on rock grows copies, blood in the river grows nothing. Winnable either way; clean in the water.
- **11 Kateel:** the only level in rain. Your blows break his stance but never lower his bar; five hives ring the
  rock, each serves once, and the bees leave the last blow to you.
- **12 The Fort:** two lives on one pool. The first body stays where it fell; the second steps out of its breast.
- **13 Amaravati:** marble on banks of cloud, and through the gaps the land you crossed, your fires burning on it.
  The night lightens as you climb. He goes through bow, sword and shield, mace and bare hands; at half the court
  tears loose and rises; when he falls the sun comes up, the first daylight in the game.

## Decided

The owner's rulings of 2026-11-21 are rules 6 and 7; rule 6 was narrowed on 2026-11-28 to a few screens. What follows from them:

- You land the last blow on every boss, the kings included. She is still never shown.
- Bhasmāsura stays, though in his legend Vishnu as Mohini ends him.
- Costumes are the game's own. The Yakshagana staging is a reference for look, and its cast was not confirmed.
- Rows 8, 10, 12 and 13 were written from memory of the text and stand as they are.
- Levels 4 to 13 each get a Kannada title beside the English one, as levels 1 to 3 have.
- Level 13 is the city Śumbha took from Indra, not a bare summit (owner, 2026-11-29), and it is named Amaravati
  (owner, 2026-11-30). In the text the kings take Indra's rule over the three worlds; the city on the cloud is the
  game's picture of it.

## Sources

- Text, Pargiter's translation: [army of Mahisha](https://www.wisdomlib.org/hinduism/book/the-markandeya-purana/d/doc117157.html),
  [slaying of Mahisha](https://www.wisdomlib.org/hinduism/book/the-markandeya-purana/d/doc117158.html),
  [Dhūmralocana](https://www.wisdomlib.org/hinduism/book/the-markandeya-purana/d/doc117165.html),
  [the foretold forms](https://www.wisdomlib.org/hinduism/book/the-markandeya-purana/d/doc117171.html)
- Aruṇa and the bees: [Devi Bhagavata 10.13](https://www.wisdomlib.org/hinduism/book/devi-bhagavata-purana/d/doc57377.html),
  [Bhramari](https://en.wikipedia.org/wiki/Bhramari)
- Places: [Kollur and the coast's seven holy places](https://www.hindu-blog.com/2019/08/parashurama-kshetra-in-karnataka-7.html),
  [Yana](https://en.wikipedia.org/wiki/Yana,_India),
  [Banashankari](https://en.wikipedia.org/wiki/Banashankari_Amma_Temple),
  [Kateel troupes](https://udayavani.com/english-news/kateel-melas-annual-tour-begins-today)
- Mahisha honoured in Mysuru: [The News Minute](https://www.thenewsminute.com/karnataka/ktaka-cops-deny-permission-for-mahisha-dasara-rally-dalit-groups-question-move)
