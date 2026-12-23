// Every sentence the player reads. Quotes from Descartes are John Veitch's translation (1901), public domain.

export type Belief = "hands" | "awake" | "sun" | "math";
export type Ending = "stop" | "circle" | "regress";
export type Stance = "moore" | "skeptic" | "closure" | "context";

export const beliefs: Record<Belief, string> = {
  hands: "I have hands.",
  awake: "I'm awake at this moment.",
  sun: "The sun will rise tomorrow.",
  math: "2 + 3 = 5.",
};

/** The first two "How do you know?" questions depend on what you picked. After that they are the same for everyone. */
export const firstSteps: Record<Belief, { q: string; a: [string, string] }[]> = {
  hands: [
    { q: "How do you know that you have hands?", a: ["I can see them.", "I can feel them."] },
    { q: "How do you know your senses aren't deceiving you?", a: ["They haven't failed me before.", "Other people see my hands too."] },
  ],
  awake: [
    { q: "How do you know that you're currently awake?", a: ["Things seem real.", "I can recall how I got here."] },
    { q: "Dreams seem real to us while we experience them, and they include memories as well. How do you know this isn't a dream?", a: ["Dreams are confusing and vague.", "I can pinch myself."] },
  ],
  sun: [
    { q: "How do you know that the sun will rise tomorrow?", a: ["It's been rising ever since the beginning of time.", "The laws of physics ensure it."] },
    { q: "Why does the past matter for predicting the future?", a: ["There are natural laws that don't change.", "That's how things have always happened."] },
  ],
  math: [
    { q: "How do you know that 2 + 3 = 5?", a: ["I can count it on my fingers.", "It's defined that way."] },
    { q: "How do you know you'll never make mistakes counting or reasoning?", a: ["I can try it again.", "Everybody gets the same result."] },
  ],
};

export const laterSteps = [
  {
    q: "And how do you know that's reliable?",
    a: [
      { text: "It's worked every time I've checked.", go: "next" as const },
      { text: "It fits with everything else I believe.", go: "circle" as const },
    ],
  },
  {
    q: "How do you know your checking works? You're using the same mind to check itself.",
    a: [
      { text: "I'll check the checking.", go: "next" as const },
      { text: "At some point I just have to trust something.", go: "stop" as const },
    ],
  },
  {
    q: "Okay, and how do you know the checking of the checking works?",
    a: [{ text: "Keep going.", go: "regress" as const }],
  },
];

export const obvious = "It's just obvious. It doesn't need a reason.";

export const endings: Record<Ending, { name: string; camp: string; you: string; problem: string }> = {
  stop: {
    name: "It ends at some point",
    camp: "Foundationalism",
    you: "You've reached a point that you don't think requires any reasons.",
    problem: "Why should it end there? An opponent of yours can find some other point to end at.",
  },
  circle: {
    name: "It's circular",
    camp: "Coherentism",
    you: "Your belief is backed up by other beliefs, and those are dependent on the first one.",
    problem: "Something completely imaginary can support itself too.",
  },
  regress: {
    name: "It continues to infinity",
    camp: "Infinitism",
    you: "Every answer led to yet another question, and you kept going.",
    problem: "It can never come to an end.",
  },
};

export const trilemma = {
  head: "So there's the trilemma",
  body: "Anytime you keep asking why, you either reach an end, go around in circles, or go on forever. Sextus Empiricus put this into words around 200 CE, and Diogenes Laertius says it came from a philosopher known as Agrippa. Philosophers still debate which one is the worst.",
};

export const dream = {
  head: "The dream",
  quote: "\u201cI am in this place, seated by the fire, clothed in a winter dressing gown, that I hold in my hands this piece of paper.\u201d",
  cite: "Descartes, Meditation I (1641)",
  ask: "One of these rooms is a dream. Which one?",
  left: "The left one",
  right: "The right one",
  tells: "The dream had daylight in the window at night, a candle burning upside down, and an apple floating in the air.",
  point: "You got it because you could see both rooms at once. When you're actually dreaming there's no second room to compare it to.",
  missed: "And you had both rooms right next to each other. When you're actually dreaming you don't even get that.",
  quote2: "\u201cThere exist no certain marks by which the state of waking can ever be distinguished from sleep.\u201d",
  cite2: "Descartes, Meditation I",
  ask2: "So can you be sure you're not dreaming right now?",
  yes: "Yeah, I'm sure",
  no: "No, I can't be sure",
};

export const demon = {
  head: "The demon",
  body: "Even in a dream, 2 + 3 is still 5. So Descartes came up with something way worse than a dream.",
  quote: "\u201cSome malignant demon, who is at once exceedingly potent and deceitful, has employed all his artifice to deceive me.\u201d",
  cite: "Descartes, Meditation I",
  ask: "If there was a demon like that, what could you still trust? Doubt things one at a time.",
  steps: [
    { button: "Doubt the fire and the candle", line: "Lights can be faked." },
    { button: "Doubt the chair, the table, the room's things", line: "Objects can be faked." },
    { button: "Doubt colours and shapes", line: "Even the way things look can be faked." },
    { button: "Doubt that 2 + 3 = 5", line: "The demon could make you add it wrong every single time." },
  ],
  left: "There's one thing left: whoever is doing the doubting.",
  quote2: "\u201cI am, I exist, is necessarily true each time it is expressed by me, or conceived in my mind.\u201d",
  cite2: "Descartes, Meditation II",
  next: "But is that enough to get everything else back?",
};

export const vat = {
  head: "The vat",
  body: "The modern version swaps the demon for a computer. Suppose your brain is in a vat, wired up so every signal feels exactly like this. You couldn't tell from the inside. Now look at three claims.",
  claims: [
    "I know I have hands.",
    "I don't know that I'm not a brain in a vat.",
    "If I know I have hands, then I know I'm not a handless brain in a vat.",
  ],
  agree: "True",
  disagree: "False",
  clash: "These can't all be true. If you know you have hands (1), and knowing that means you know you're not a brain in a vat (3), then you do know you're not one. But (2) says you don't. So one of them has to go.",
  fine: "Those fit together. Keep going and you'll see who else took the same way out.",
  context: "It depends on who's asking",
};

export const stances: Record<Stance, { name: string; who: string; says: string }> = {
  moore: {
    name: "Moorean",
    who: "G. E. Moore, 1939",
    says: "You gave up claim 2. Moore held up his hands in a lecture and said he knew he had them, so he knew he wasn't being fooled. He trusted common sense over any argument.",
  },
  skeptic: {
    name: "Skeptic",
    who: "Sextus Empiricus, Descartes's doubt, and many since",
    says: "You gave up claim 1. You can't rule out the vat, so you don't really know you have hands. The ancient skeptics said stop judging either way, and you'd actually be calmer for it.",
  },
  closure: {
    name: "Closure denier",
    who: "Fred Dretske, 1970, and Robert Nozick, 1981",
    says: "You gave up claim 3. You can know you have hands without knowing every weird thing that follows from it. The vat's too far from real life to count against you.",
  },
  context: {
    name: "Contextualist",
    who: "Keith DeRose and David Lewis, 1990s",
    says: "You said it depends. On a normal day the bar for \u201cknow\u201d is low, so you know you have hands. In a philosophy class the bar goes way up, and then you don't. The facts are the same. What changed is how strict you're being.",
  },
};

export const stanceProblem: Record<Stance, string> = {
  moore: "People say Moore just assumed the thing he was supposed to prove. The skeptic asked how he knew, and \u201cI just do\u201d is kind of dodging the question.",
  skeptic: "If you don't know anything, how do you get through a day? Sextus said you can still act on how things seem. You just don't claim to know them.",
  closure: "You end up saying weird stuff like \u201cI know I have hands, but I don't know I'm not a handless brain in a vat.\u201d DeRose called sentences like that abominable.",
  context: "People say this changes the subject. The skeptic asked about knowledge, and this is an answer about how we use a word.",
};

export const intro = {
  kicker: "An explorable about skepticism",
  title: ["How do you", "know?"],
  by: "By Armaan Seth",
  body: [
    "Skepticism is the belief that you know less than you think. It's been an ongoing debate in philosophy for more than 2,000 years.",
    "Choose something you're sure of. This project is going to keep asking you how you know it, and all your answers will become stars. Then five well known thought experiments strip everything from you.",
  ],
  time: "Takes about 15 minutes. Turn your sound on.",
  start: "Begin",
  loading: "Lighting the fire",
};

export const pick = {
  head: "Choose something you're absolutely sure of.",
  note: "Click a star, or pick from the list.",
  where: { hands: "the paper in his hands", awake: "the chair by the fire", sun: "the moon outside", math: "the clock" } as Record<Belief, string>,
};

export const chain = {
  intro: "Be truthful, because you'll have to back up your answers.",
  regress: ["I'll check that too.", "And that.", "And that one.", "And the one after."],
  next: "What just happened?",
};

export const dreamExtra = {
  setup: "Descartes is sitting by his fire, and he's sure he's awake. Then he remembers he's dreamed this exact thing before, the fire and everything, when he was really just in bed.",
  show: "Show me",
  drag: "Drag the line across to compare them.",
  right: "Yep, that was the dream.",
  wrong: "Nope, that one was real. The other one was the dream.",
  sureYes: "Okay. Remember you said that, because it's coming back at the end.",
  sureNo: "Descartes couldn't either. So he decided to doubt anything a dream could fake.",
};

export const demonExtra = {
  think: "I think.",
  cogito: "This is the famous one. Descartes later put it in Latin, cogito, ergo sum. I think, therefore I am. If you're doubting, you're thinking, and if you're thinking, there has to be a you.",
  onward: "Next: tomorrow",
};

export const vatExtra = {
  source: "Hilary Putnam made this version famous in 1981.",
  check: "Check my answers",
  pickOne: "Which one do you give up?",
  many: "You got rid of more than one. You only have to drop one, so which goes first?",
  giveUp: "Give up",
  orElse: "Or maybe none of them is simply true or false:",
};

export const tensions = {
  head: "Where your answers pull apart",
  none: "Your answers all fit together. That's hard to do, to be honest.",
  noDreamMoore: "You said you can't be sure you're not dreaming, but you also said you know you're not a brain in a vat. Those would fool you the same way, so why does only one of them bother you?",
  dreamSkeptic: "You're sure you're not dreaming, but you can't rule out the vat. What's the difference?",
  stopSkeptic: "At the start you stopped and just trusted something. A real skeptic can't do that. If you can trust that, why not your hands?",
  regressMoore: "You said the reasons never end, but you're sure about your hands. If there's never a last reason, what makes that one okay?",
  circleMoore: "Your reasons held each other up in a circle, but Moore's hands don't lean on anything. Those are two pretty different answers.",
  wrongSure: "You got the dream room wrong, and then you said you're sure you're not dreaming right now.",
  mooreSkeptic: "You said Moore's hands answer the skeptic, and then you went with the skeptic anyway.",
  waxMoore: "You couldn't rule out a wax apple, but you can rule out being a brain in a vat? Okay.",
  allThree: "You marked all three vat claims true, and they can't all be true.",
  caveSkeptic: "You'd believe one guy who says there's a world outside the cave, but you won't believe yourself about having hands.",
  sunHabit: "The one thing you were absolutely sure of was the sun rising tomorrow. Then later you said you don't have a reason, you just expect it.",
  sunCircle: "The one thing you were absolutely sure of was the sun rising tomorrow. Your reason was the past, and the only proof that the past is a good guide is also the past.",
};

export const result = {
  head: "What kind of skeptic you are",
  path: "Your path",
  started: "You were sure that",
  chainEnd: "Your reasons",
  dreamGuess: "The dream test",
  dreamSure: "Sure you're awake?",
  vatGave: "The vat",
  sources: "Sources",
  again: "Start again",
};

export const sources = [
  "Plato, Republic, book VII, around 375 BC, translated by Benjamin Jowett",
  "Sextus Empiricus, Outlines of Pyrrhonism, around 200 CE",
  "Diogenes Laertius, Lives of the Eminent Philosophers, book IX",
  "Ren\u00e9 Descartes, Meditations on First Philosophy (1641), translated by John Veitch (1901)",
  "David Hume, An Enquiry Concerning Human Understanding (1748), sections IV and V",
  "Pierre-Simon Laplace, A Philosophical Essay on Probabilities (1814), translated by F. W. Truscott and F. L. Emory (1902)",
  "Bertrand Russell, The Problems of Philosophy (1912), chapter VI",
  "Hilary Putnam, Reason, Truth and History (1981)",
  "G. E. Moore, \u201cProof of an External World\u201d (1939)",
  "Fred Dretske, \u201cEpistemic Operators\u201d (1970)",
  "Robert Nozick, Philosophical Explanations (1981)",
  "Keith DeRose, \u201cSolving the Skeptical Problem\u201d (1995)",
  "David Lewis, \u201cElusive Knowledge\u201d (1996)",
  "Sextus Empiricus, Against the Logicians, book II, around 200 CE",
  "Fritz Mauthner, Beitr\u00e4ge zu einer Kritik der Sprache (1901)",
  "Ludwig Wittgenstein, Tractatus Logico-Philosophicus (1921), 6.54",
  "Armaan Seth, \u201cNot in Mauthner's Sense: Wittgenstein, Mauthner, and the Pyrrhonian Critique of Language\u201d",
];

// ---------------------------------------------------------------- added chapters

export const checks = {
  head: "Test it",
  intro: "People who lucid dream do these little tests to check if they're dreaming, because in a dream they usually go wrong. Try three of them while you're awake.",
  clock: { button: "Look at the clock", awake: "The second hand ticks once a second. That's normal.", dream: "The hands are spinning. You can't even read the time." },
  page: { button: "Read the page twice", awake: "Same words both times.", dream: "The words changed when you read it again." },
  pinch: { button: "Pinch yourself (press and hold)", awake: "Ouch. Yeah, still here.", dream: "It feels like a pinch. You don't wake up though." },
  awakeDone: "Everything checks out, so you're pretty much awake.",
  nowDream: "Now do the same tests in a dream.",
  enterDream: "Fall asleep",
  dreamDone: "The tests caught this one. But a dream doesn't have to fail them. A good enough dream could pass any test you can think of.",
  next: "Try a harder test",
};

export const math = {
  ask: "Quick. What's 2 + 3?",
  submit: "Answer",
  after: (typed: string, shown: string) => `You typed ${typed}, but the screen says ${shown}. So which one's right? Maybe the demon changed the screen. Maybe it changed what you remember typing.`,
  note: "So it can mess with the world around you, and it can mess with your thinking too.",
};

export const lab = {
  scan: "Wait. Something's wrong with the room.",
  head: "The vat",
  body: "This is the modern version. Hilary Putnam made it famous in 1981. Your brain's in a jar, and a computer sends it the same signals your eyes, ears and skin would. The room on the TV is what the brain thinks is happening.",
  signalsHead: "You're the scientist. Send it a signal.",
  signals: { fire: ["Put the fire out", "Light the fire"], day: ["Make it daytime", "Make it night"], rain: ["Make it rain", "Stop the rain"], pain: ["A pain in the hand", "A pain in the hand"] },
  signalsNote: "To the brain all of that feels completely real. It's got nothing else to check it against.",
  twist: "Putnam himself said the story doesn't even work. If your brain had always been in a vat, you couldn't be thinking about real vats or real brains, so you couldn't truly say \u201cI am a brain in a vat.\u201d Not everybody buys that.",
  puzzle: "Okay, now a puzzle. Mark each one true or false.",
  next: "Next: three ways out",
};

export const replies = {
  head: "Three ways out",
  intro: "One of the three has to go, and philosophers have tried dropping every single one. Try them out.",
  moore: {
    head: "Keep your hands",
    who: "G. E. Moore, 1939",
    body: "In 1939 Moore gave a lecture where he held up his hands and said that proves the outside world exists. That's pretty much the whole proof.",
    hold: "Press and hold to raise a hand",
    lines: ["Here is one hand.", "And here is another.", "So at least two human hands exist.", "So there are things outside my mind."],
    ask: "Does that answer the skeptic?",
    yes: "Yeah. I'm more sure of my hands than of any argument.",
    no: "No. He just ignored the question.",
    afterYes: "That's what Moore thought. He was more sure of \u201chere is a hand\u201d than of anything the skeptic said, so he threw out the argument.",
    afterNo: "A lot of philosophers are with you. The skeptic asked how he knows, and Moore pretty much said he just does.",
  },
  closure: {
    head: "Drop the link",
    who: "Fred Dretske, 1970",
    body: "Dretske's example was a zebra at the zoo that could actually be a mule painted to look like one. We'll use the apple on Descartes's table.",
    zoom: "Look closer",
    looks: ["It looks like an apple.", "Red, a little shine, a stalk.", "Even close up, it looks exactly like an apple."],
    ask: "You know it's an apple. Do you know it isn't a perfect wax copy?",
    yes: "Yeah",
    no: "No, I couldn't tell",
    afterNo: "So you know it's an apple, but you don't know it isn't wax. Dretske's fine with that. He says you can know something without ruling out every weird possibility.",
    afterYes: "How though? A perfect copy would look exactly the same. Dretske says you can still know it's an apple without ruling that out.",
  },
  context: {
    head: "It depends on the stakes",
    who: "Keith DeRose, 1992",
    body: "It's Friday afternoon. The bank was open when you went two Saturdays ago. Do you know it'll be open tomorrow?",
    slider: "What's riding on it?",
    stakes: ["Nothing much", "A small late fee", "This month's rent", "Your house"],
    verdicts: ["Yeah, you know.", "Probably. You know.", "Hmm. You'd better check.", "No. You don't know until you check."],
    seminar: "Now you're in a philosophy class, and somebody brings up brains in vats.",
    seminarVerdict: "With the bar that high you barely know anything. Walk out of class and it drops back down, and you know you have hands again.",
  },
  pick: "Which way out do you take?",
  options: [
    { stance: "skeptic", text: "Drop claim 1. I don't really know I have hands." },
    { stance: "moore", text: "Drop claim 2. I do know I'm not a brain in a vat." },
    { stance: "closure", text: "Drop claim 3. Knowing I have hands doesn't mean ruling out vats." },
    { stance: "context", text: "None of them is just true or false. It depends how strict you're being." },
  ] as { stance: Stance; text: string }[],
};

export const tryEndings = {
  head: "Try the other endings",
  note: "Tap an ending to see it happen to your constellation.",
};

export const card = {
  title: "How do you know?",
  path: "Your path",
  constellation: "Your constellation",
  consistency: "Consistency",
  score: (n: number) => n === 0 ? "No contradictions found" : `${n} place${n > 1 ? "s" : ""} where your answers pull apart`,
  by: "An explorable by Armaan Seth",
};

export const cinema = {
  lines: [
    "Everything you were sure of could be fake.",
    "The fire. The room. Your own hands.",
    "Every reason you gave.",
    "The whole sky.",
    "Except one thing.",
  ],
  think: "I think,",
  am: "therefore I am.",
};

// ---------------------------------------------------------------- the cave

export const cave = {
  label: "Plato, around 375 BC",
  head: "The cave",
  body: "Plato has us picture people who've been chained up in a cave since childhood, facing a wall. There's a fire behind them, and people pass objects in front of it. All they've ever known is the shadows on the wall.",
  you: "You're one of them. You can't turn your head, but you can turn the thing behind you.",
  start: "Look at the wall",
  drag: "Drag left and right to turn it",
  ask: "What are you looking at?",
  hint: "Turn it, silly. There are three different things to find.",
  found: { bird: "A bird.", person: "A man.", tree: "A tree." },
  all: "That's three different things. Now look behind you and see what's been making the shadows.",
  turn: "Turn around",
  quote: "\u201cTo them, I said, the truth would be literally nothing but the shadows of the images.\u201d",
  cite: "Plato, Republic, book VII",
  film: ["It was just one thing.", "So you stand up and walk away from it.", "And now you see reality.", "Don't you?"],
  twist: "How can you be sure this isn't another wall?",
  after: "Everybody in the cave knew for sure. They named everything and agreed with each other, and they were wrong about what they were looking at.",
  story: "In Plato's story, one prisoner leaves the cave, sees the sun, and comes back down to tell everyone. Let's say he comes down to you.",
  ask2: "Do you believe him?",
  yes: "Yes. He's been there.",
  no: "No. I know what I can see.",
  afterYes: "Then you're taking his word for something you've never seen. That's pretty much how you know most things though.",
  afterNo: "They didn't either. In the story they laugh at him, and they say they'd kill anybody who tried to take them out of there.",
  next: "Next: the dream",
};

// ---------------------------------------------------------------- tomorrow

export const tomorrow = {
  label: "David Hume, 1748",
  head: "Tomorrow",
  body: "Okay, so you know you exist. What about tomorrow? The sun's come up every single day of your life. Does that mean it's coming up again?",
  wait: "Wait for morning",
  again: "Wait for the next one",
  hold: "Press and hold to let the days go by",
  mornings: (n: number) => (n === 1 ? "morning" : "mornings"),
  odds: "Odds that the sun comes up tomorrow",
  rule: "This guy Pierre-Simon Laplace had a rule for it. Every time you see a sunrise, the odds of another one go up by one.",
  laplace: "Laplace figured history was about five thousand years old. That's 1,826,213 sunrises, so he put the odds of one more at 1,826,214 to 1.",
  life: "A long human life",
  one: "Wait for one more",
  empty: "And this one's tomorrow.",
  never: "Nothing you'd ever seen ruled this out.",
  quote: "\u201cThat the sun will not rise to-morrow is no less intelligible a proposition, and implies no more contradiction than the affirmation, that it will rise.\u201d",
  cite: "Hume, An Enquiry Concerning Human Understanding, IV",
  chicken: "Bertrand Russell has this example with a chicken. A man feeds it every single day, so every day it gets more sure he's bringing food. Then one day he wrings its neck.",
  ask: "So why do you expect the sun tomorrow?",
  reasons: [
    { id: "past", text: "Because it's always risen before.", reply: "But now you're using the past to prove the past tells you about the future. That's circular." },
    { id: "laws", text: "Because the laws of physics say so.", reply: "And how do you know the laws still work tomorrow? Because they always have, so you're right back at the first answer." },
    { id: "habit", text: "I can't give you a reason. I just do.", reply: "That's pretty much what Hume said. We expect the sun because we're used to it. There's no argument behind it, and we couldn't get by without it." },
  ] as { id: "past" | "laws" | "habit"; text: string; reply: string }[],
  quote2: "\u201cCustom, then, is the great guide of human life.\u201d",
  cite2: "Hume, An Enquiry Concerning Human Understanding, V",
  dawn: "There it is. That's 1,826,214.",
  next: "Next: the vat",
};
export type SunReason = "past" | "laws" | "habit";

// ---------------------------------------------------------------- the ladder: his own story, one rung at a time

export const ladder = {
  open: "One last thing",
  who: "Armaan Seth",
  climb: "Climb",
  steps: [
    "So I was on this debate team at my old school, and our coach left after the first semester. This guy came to fill in. He was a college freshman, he'd just gotten off the debate circuit, and he was tutoring us on the side for free until the school actually brought him in as a coach.",
    "He's the one who showed me there's this whole other side of Lincoln Douglas debate. It's really philosophical. Take skepticism. Everybody else is weighing extinction or AI or proliferation treaties. The skeptic just goes, okay, but what's an obligation?",
    "There's this one I tell my friends. Me and my friend were on the bus, and he'd never thought about skepticism before. So I told him, imagine you're driving to work. Five people are waiting for you. If you make it, you all get the promotion, and if you don't, nobody does.",
    "But there's a dying dog on the side of the road. Obviously you save the dog. But the utilitarian says leave the dog, go to work, because more people end up happy.",
    "Then I do the apple. I'm not holding anything, and I say, let's say I have an apple in my hand. The idea of the apple is there. The apple isn't. Moral words work the same way. We say them, but we don't really know what they mean.",
    "I wrote a whole research paper on this. It's about language, this guy Fritz Mauthner, and a ladder. If a skeptic wants to say language doesn't work, he has to say it in language. So how do you even do that?",
    "Sextus Empiricus said it's like climbing a ladder and then kicking it away. Mauthner said you have to smash every rung as you step on it.",
  ],
  top: "Then Wittgenstein ended his whole book with it: once you've climbed the ladder, throw it away. It goes crazy.",
  throw: "Throw it away",
  end: [
    "When I ran skepticism in front of parent judges, it got shut down. They don't really hear the arguments, they give the ballot to whoever sounds the most emotional. I'm tired of that. When I actually sit down with somebody and talk to them about it, they change their mind, just like my friend did.",
    "That's what I want here. I want you to walk away thinking about this stuff in a different way. It's pretty much the same thing we do every day anyway. Curiosity, right?",
  ],
  title: "How do you know?",
  by: "by Armaan Seth",
  paper: "Read my paper",
  link: "https://philarchive.org/rec/SETTOQ",
};

export const credits = [
  "Music by Scott Buckley (www.scottbuckley.com.au), released under CC BY 4.0: Titan, Adrift Among Infinite Stars, Shadows and Dust, Passage of Time, Midvinter, Reverie, Monomyth: The Encounter, Time and Space, Aurora, Hymn to the Dawn, Race the Sun, Uprising, Decoherence, Stars in Her Skies, Last and First Light. Cut to length for this page.",
  "The sun is real footage from NASA's Solar Dynamics Observatory, 19 July and 31 August 2012. Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of Helioviewer.org.",
  "Every sunrise is real. They were filmed from the International Space Station by the people on board, between 2018 and 2026. The streak in the first one is a real comet, C/2024 G3 (ATLAS). Video courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center (eol.jsc.nasa.gov).",
  "The hands are a 3D model, from a sculpt by the Blender Studio (CC0). The second one is the same hand, flipped. The sky behind them is from a video by SHVETS production (Pexels).",
  "The stars are NASA's Deep Star Maps (NASA Goddard Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC).",
  "The galaxy is Messier 83 (photograph: ESO). The pillars are the Pillars of Creation (photograph: NASA, ESA/Hubble and the Hubble Heritage Team) and the ridge in front of them is the Cosmic Cliffs (photograph: NASA, ESA, CSA, and STScI). All three are CC BY 4.0. They were cut out, their stars were removed, and they were given depth.",
  "The moon is NASA's CGI Moon Kit, from Lunar Reconnaissance Orbiter photographs. The brain is a real one: the shape comes from the 7 Tesla MRI scan by Edlow and others, 2019 (OpenNeuro ds002179, CC0). Its colour and blood vessels were added.",
  "The map in the study is by Henricus Hondius, printed in Amsterdam in 1641 (Library of Congress, Geography and Map Division). The rug is a Star Ushak carpet, from a photograph by The Metropolitan Museum of Art (open access).",
  "Models, rock and the view from the cave are from Poly Haven (CC0). Fire, cave, wind, clock and water recordings by Joseph Sardin, BigSoundBank (CC0). Orchestra hits from VSCO 2 Community Edition (CC0), harp from tonejs-instruments (CC BY 3.0), small sounds by Kenney (CC0).",
];
