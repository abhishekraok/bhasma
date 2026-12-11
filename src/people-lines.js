// What the people at the fires say (STORY.md) and how each is voiced. Plain data: src/people.js shows and plays it,
// and tools/voices.py reads it to record the lines (public/voice/<key>.mp3, listed in src/people-voices.js).
//
// One scene per level: which fire (0 by the start, 1 halfway, 2 before the boss), who sits there, and what is said,
// one line per visit, in order. `after` is said instead once the level's boss has fallen.
export const SCENES = {
  1: { fire: 1, who: ['king'], lines: [
    ['king', `You lit this? Then I will sit by it. I had a kingdom once. My own ministers sold it while I was away at war.`],
    ['king', `I rode into the forest and said I was going hunting. Nobody followed to see whether it was true.`],
    ['king', `Does my elephant eat? That is what I lie awake asking. Not the throne. The elephant.`],
  ] },
  2: { fire: 1, who: ['merchant'], lines: [
    ['merchant', `A fire, and nobody at it but you. My sons took the house and the ships and put me on the road.`],
    ['merchant', `And I sit here wondering whether they have eaten. Tell me why a man does that.`],
    ['merchant', `They say there is one in the hills who can answer it. A sage. I am walking until I find him.`],
  ] },
  3: { fire: 2, who: ['king', 'merchant'], lines: [
    ['king', `This one was a merchant and I was a king, and the road has made us the same.`],
    ['merchant', `We ask the same question. Why do we love what threw us out?`],
    ['king', `The sage is higher up, they say, where the trees stop. We go on when the forest is quiet.`],
  ] },
  4: { fire: 1, who: ['sage'], lines: [
    ['sage', `Sit. You are one of hers: I can smell the ash. The light you carry to the fires is tejas.`],
    ['sage', `When the asuras took the worlds, each god gave up his light, and the lights became one. That is the Goddess. She is still being made.`],
    ['sage', `A king and a merchant are climbing after you with a question. Light the fires, and they will find the way.`],
  ] },
  5: { fire: 1, who: ['merchant'], lines: [
    ['merchant', `The sage says my question has an answer, and that the answer is her. I do not know yet what he means.`],
    ['merchant', `Everything here is ash. I weighed spice for forty years and never once weighed ash. It is lighter than it looks.`],
    ['merchant', `The one in those rocks was given a gift and asked for the worst use of it. I have known men like that. I may have been one.`],
  ] },
  6: { fire: 1, who: ['king'], lines: [
    ['king', `I have slept in camps like this. Count the cook fires and halve it: that is how many will stand when the horns blow.`],
    ['king', `Cikṣura commands here. An archer first, and worse when he closes. Behind him waits one who rides.`],
    ['king', `I led men like these against men like these. From here I could not tell you which side was mine.`],
  ] },
  7: { fire: 2, who: ['sage'], lines: [
    ['sage', `Above you is Mahiṣa. He won what he holds by a penance the gods could not refuse. Do not think him small.`],
    ['sage', `He will come at you as a bull, a lion, a man, an elephant. A king who will not kneel has many shapes to stand in.`],
    ['sage', `When he falls, do not be glad of it. This hill will carry his name longer than anything carries ours.`],
  ] },
  8: { fire: 1, who: ['merchant', 'king'], lines: [
    ['merchant', `Mahiṣa is down and the roads are no safer. Two brothers in the north hold what he held, and more.`],
    ['king', `Śumbha and Niśumbha. They sent to her and asked for her hand, the way one sends for a horse.`],
    ['merchant', `She answered that she would marry whoever beat her in battle. So here come their generals.`],
  ] },
  9: { fire: 1, who: ['merchant'], lines: [
    ['merchant', `A hundred years without rain. I dug tanks once, for merit and for my name on the stone. The stone is what is left.`],
    ['merchant', `Durgama took the Vedas, so the rites stopped, and the rain is a rite. Even I can follow that sum.`],
    ['merchant', `When she ends him, the sage says, she will take his name: Durgā. Some debts are paid in names.`],
    ['merchant', `Drink little here. Nothing in this country gives twice.`],
  ] },
  10: { fire: 1, who: ['sage'], lines: [
    ['sage', `By water, an old story. Before there was a world there was only sea, and Vishnu asleep on it.`],
    ['sage', `Two asuras, Madhu and Kaiṭabha, rose from the sleeper and went to kill the maker of worlds. The sleep on Vishnu's eyes was her.`],
    ['sage', `She stepped aside and he woke. He fought them five thousand years, and killed them where there was no water: on his own thigh.`],
  ] },
  11: { fire: 1, who: ['king'], lines: [
    ['king', `My country was like this in the rains. I used to curse the mud. I would give the other kingdom back to stand in it.`],
    ['king', `Aruṇa asked that nothing on two legs or four should kill him, and thought he had named everything.`],
    ['king', `I asked for less than he did, and guarded it worse.`],
  ] },
  12: { fire: 2, who: ['merchant'], lines: [
    ['merchant', `I have stopped asking whether they have eaten. I noticed it yesterday, the way you notice a pain has gone.`],
    ['merchant', `Niśumbha keeps this door for his brother. That is love too. It will not save either of them.`],
    ['merchant', `If she asks me what I want, I know now. Not the house. To know what was mine and what never was.`],
  ] },
  13: { fire: 2, who: ['king', 'sage', 'merchant'], lines: [
    ['sage', `This is the last fire. Above it is Śumbha, alone, and after him there is no one.`],
    ['king', `I will ask her for my kingdom. I am not ashamed of it. And for one after it that cannot be taken.`],
    ['merchant', `I will ask her for nothing to hold.`],
    ['sage', `Go up. You have carried her to every fire on the way. Carry her the last of it.`],
  ], after: [
    ['king', `It is morning. I had forgotten what colour things are.`],
    ['merchant', `She gave what we asked. He goes down to his throne. I am staying where I am.`],
    ['sage', `And you, ash? Sit. The fire is yours for as long as you want it.`],
  ] },
};

// The voices: an OpenAI voice for each speaker, and the direction the model is given for them. Change a line, a voice
// or a direction, then run tools/voices.py: until then a changed line is shown without a voice.
export const VOICES = {
  king: { id: 'cedar', who: 'Suratha, a king who lost his kingdom to his own ministers and rode away into the forest', manner: 'low and level, proud out of habit, tired; the grief stays under the words. Unhurried.' },
  merchant: { id: 'echo', who: 'Samadhi, a merchant whose sons took his house and his ships and put him on the road', manner: 'plain and a little hoarse, a practical man puzzled by his own tenderness; hurt, without self-pity.' },
  sage: { id: 'ballad', who: 'Medhas, an old sage of the forest, telling a tale he has told many times', manner: 'old, calm, dry and kind; unhurried, each sentence set down and left.' },
};
// The names in the lines. Those a reader stumbles on are respelled for the recording only (the card shows the line as
// written); the rest stand as they are, listed so that the check which hears each take back knows them for names.
export const SAID_AS = {
  'Cikṣura': 'Chikshura', 'Mahiṣa': 'Mahisha', 'Niśumbha': 'Nishumbha', 'Śumbha': 'Shumbha', 'Kaiṭabha': 'Kaitabha', 'Aruṇa': 'Aruna', 'Durgā': 'Durga',
  Durgama: 'Durgama', Vedas: 'Vedas', Vishnu: 'Vishnu', Madhu: 'Madhu', asuras: 'asuras', tejas: 'tejas',
};
// A line's clip is public/voice/<key>.mp3: l<level>-<n>, or l<level>-a<n> for a line said after the boss has fallen.
export const lineKey = (level, after, i) => `l${level}-${after ? 'a' : ''}${i}`;
// FNV-1a over the text's UTF-8. A clip is played only while its line still reads as it did when it was recorded.
export function fnv(s) { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); }
