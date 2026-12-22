// Every sentence the player reads. Quotes from Descartes are John Veitch's translation (1901), public domain.

export type Belief = "hands" | "awake" | "sun" | "math";
export type Ending = "stop" | "circle" | "regress";
export type Stance = "moore" | "skeptic" | "closure" | "context";

export const beliefs: Record<Belief, string> = {
  hands: "I have hands.",
  awake: "I'm awake right now.",
  sun: "The sun will rise tomorrow.",
  math: "Two plus three is five.",
};

/** The first two "How do you know?" questions depend on what you picked. After that they are the same for everyone. */
export const firstSteps: Record<Belief, { q: string; a: [string, string] }[]> = {
  hands: [
    { q: "How do you know you have hands?", a: ["I can see them.", "I can feel them."] },
    { q: "How do you know your senses aren't fooling you?", a: ["They've always worked before.", "Everyone else sees my hands too."] },
  ],
  awake: [
    { q: "How do you know you're awake right now?", a: ["Everything feels real.", "I remember how I got here."] },
    { q: "Dreams feel real while you're in them, and they come with memories too. How do you know this isn't one?", a: ["Dreams are blurry and strange. This isn't.", "I could pinch myself."] },
  ],
  sun: [
    { q: "How do you know the sun will rise tomorrow?", a: ["It has risen every single day so far.", "Physics says the Earth keeps turning."] },
    { q: "Why should the past tell you anything about tomorrow?", a: ["Nature follows laws that don't change.", "Because that has always worked before."] },
  ],
  math: [
    { q: "How do you know two plus three is five?", a: ["I can count it on my fingers.", "It's true by definition."] },
    { q: "How do you know you never slip up when you count or reason?", a: ["I can check it again.", "Everyone gets the same answer."] },
  ],
};

export const laterSteps = [
  {
    q: "And how do you know that is reliable?",
    a: [
      { text: "It has worked every time I've checked.", go: "next" as const },
      { text: "It fits with everything else I believe.", go: "circle" as const },
    ],
  },
  {
    q: "How do you know your checking works? You would be using the same mind to check itself.",
    a: [
      { text: "I'll check the checking.", go: "next" as const },
      { text: "At some point I just have to trust something.", go: "stop" as const },
    ],
  },
  {
    q: "And how do you know the checking of the checking works?",
    a: [{ text: "Keep going.", go: "regress" as const }],
  },
];

export const obvious = "It's just obvious. It doesn't need a reason.";

export const endings: Record<Ending, { name: string; camp: string; you: string; problem: string }> = {
  stop: {
    name: "It stops somewhere",
    camp: "Foundationalism",
    you: "You stopped at something you treat as needing no reason.",
    problem: "Why stop there and not one step earlier? Someone who stops at a different bedrock can say the same thing you just said.",
  },
  circle: {
    name: "It goes in a circle",
    camp: "Coherentism",
    you: "You backed your belief with other beliefs, which lean back on it.",
    problem: "A well made story can hang together perfectly and still be false.",
  },
  regress: {
    name: "It goes on forever",
    camp: "Infinitism",
    you: "Every answer needed another answer, and you kept going.",
    problem: "You never reach a reason you can rest on, so the chain never finishes.",
  },
};

export const trilemma = {
  head: "You hit the trilemma",
  body: "Every chain of reasons ends one of three ways. It stops, it loops, or it never ends. The argument is old: Sextus Empiricus wrote it down around 200 CE, and a later writer, Diogenes Laertius, credits a skeptic named Agrippa. Philosophers still argue about which ending is least bad.",
};

export const dream = {
  head: "The dream",
  quote: "\u201cI am in this place, seated by the fire, clothed in a winter dressing gown, that I hold in my hands this piece of paper.\u201d",
  cite: "Descartes, Meditation I (1641)",
  ask: "One of these rooms is a dream. Which one?",
  left: "The left one",
  right: "The right one",
  tells: "The dream had daylight in the window at night, a candle burning downward, and an apple sitting on nothing.",
  point: "You caught it because you could hold the two side by side. Inside a dream there is nothing to hold it up against.",
  missed: "You had the two side by side and still missed it. Inside a dream there is nothing to hold it up against at all.",
  quote2: "\u201cThere exist no certain marks by which the state of waking can ever be distinguished from sleep.\u201d",
  cite2: "Descartes, Meditation I",
  ask2: "So: can you be sure you're not dreaming right now?",
  yes: "Yes, I'm sure",
  no: "No, I can't be sure",
};

export const demon = {
  head: "The demon",
  body: "Descartes went one step further. Even in a dream, two and three still make five. So he imagined something worse than a dream.",
  quote: "\u201cSome malignant demon, who is at once exceedingly potent and deceitful, has employed all his artifice to deceive me.\u201d",
  cite: "Descartes, Meditation I",
  ask: "If that were true, what could you still trust? Doubt things one at a time.",
  steps: [
    { button: "Doubt the fire and the candle", line: "Lights can be faked." },
    { button: "Doubt the chair, the table, the room's things", line: "Objects can be faked." },
    { button: "Doubt colours and shapes", line: "Even the look of things can be faked." },
    { button: "Doubt that two plus three is five", line: "The demon could make you add wrong every time." },
  ],
  left: "Something is still here: the one doing the doubting.",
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
  clash: "These three can't all be true. If you know you have hands (1), and knowing that means knowing you're not a brain in a vat (3), then you do know you're not one, which is what (2) denies. One has to go.",
  fine: "That set is consistent. Here's who else gave up the same one.",
  context: "It depends on who's asking",
};

export const stances: Record<Stance, { name: string; who: string; says: string }> = {
  moore: {
    name: "Moorean",
    who: "G. E. Moore, 1939",
    says: "You gave up claim 2. Moore held up his hands in a lecture and argued he knew he had them, so he knew he wasn't being fooled. Common sense beats a clever argument.",
  },
  skeptic: {
    name: "Skeptic",
    who: "Sextus Empiricus, Descartes's doubt, and many since",
    says: "You gave up claim 1. You can't rule out the vat, so you don't know you have hands. The ancient skeptics said the calm thing to do is suspend judgment.",
  },
  closure: {
    name: "Closure denier",
    who: "Fred Dretske, 1970, and Robert Nozick, 1981",
    says: "You gave up claim 3. You can know you have hands without knowing every far-fetched thing that follows. Knowing tracks the world nearby, not every possible world.",
  },
  context: {
    name: "Contextualist",
    who: "Keith DeRose and David Lewis, 1990s",
    says: "You said it depends. In daily life the standard for 'know' is low and you know you have hands. In a philosophy seminar the standard climbs, and suddenly you don't. The word moves, not the facts.",
  },
};

export const stanceProblem: Record<Stance, string> = {
  moore: "Critics say Moore assumed the very thing in question. The skeptic asked how he knew, and \u201cI just do\u201d can sound like a dodge.",
  skeptic: "Then everyday life gets hard to explain. Sextus had a reply: you can still act on how things seem without claiming to know them.",
  closure: "It lets you say odd things like \u201cI know I have hands, but I don't know I'm not a handless brain in a vat.\u201d DeRose called sentences like that abominable.",
  context: "Critics say this changes the subject. The skeptic wanted to know about knowledge, not about how a word gets used.",
};

export const intro = {
  kicker: "An explorable about skepticism",
  title: ["How do you", "know?"],
  by: "By Armaan Seth",
  body: [
    "Skepticism is the worry that you know much less than you think. Nobody has settled it in two thousand years.",
    "Pick one thing you're sure of. I'll keep asking how you know it, and every answer you give goes up into the sky as a star. Then five famous thought experiments will try to take the whole sky away.",
  ],
  time: "About fifteen minutes. Sound on helps.",
  start: "Begin",
  loading: "Lighting the fire",
};

export const pick = {
  head: "Pick one thing you're completely sure of.",
  note: "Click a star, or pick from the list.",
  where: { hands: "the paper in his hands", awake: "the chair by the fire", sun: "the moon outside", math: "the clock" } as Record<Belief, string>,
};

export const chain = {
  intro: "Answer honestly. Each answer becomes the next thing to defend.",
  regress: ["I'll check that too.", "And that.", "And that one.", "And the one after."],
  next: "What just happened?",
};

export const dreamExtra = {
  setup: "Descartes sits by his fire, sure he's awake. Then he remembers that he has dreamed this exact scene before, by this exact fire, while lying in bed.",
  show: "Show me",
  drag: "Drag the line across the picture to compare.",
  right: "Right. That was the dream.",
  wrong: "No, that one was real. The other was the dream.",
  sureYes: "Then hold on to that. It comes back at the end.",
  sureNo: "That's where Descartes landed too. So he decided to doubt anything a dream could fake.",
};

export const demonExtra = {
  think: "I think.",
  cogito: "This is the famous cogito. Descartes later put it in Latin: cogito, ergo sum, I think, therefore I am. Doubting is a kind of thinking, so the doubting itself proves someone is there to do it.",
  onward: "Next: tomorrow",
};

export const vatExtra = {
  source: "Hilary Putnam made this version famous in 1981.",
  check: "Check my answers",
  pickOne: "Which one do you give up?",
  many: "You rejected more than one. You only need to drop one. Which goes first?",
  giveUp: "Give up",
  orElse: "Or maybe none of them is simply true or false:",
};

export const tensions = {
  head: "Where your answers pull apart",
  none: "Your answers hang together. That's rarer than it sounds.",
  noDreamMoore: "You said you can't be sure you're not dreaming, but you also said you know you're not a brain in a vat. A dream and a vat fool you in the same way. Why does one worry you and not the other?",
  dreamSkeptic: "You said you're sure you're not dreaming, yet you can't rule out the vat. What tells you one and not the other?",
  stopSkeptic: "In the first chapter you stopped the chain and just trusted something. A full skeptic doesn't get to do that. Why trust that and not your hands?",
  regressMoore: "You said the chain of reasons never ends, but you're confident you have hands. If no reason is ever final, what makes that one safe?",
  circleMoore: "Your reasons leaned on each other in a circle, but Moore's hands lean on nothing at all. Those are two different kinds of answer.",
  wrongSure: "You picked the wrong room as the dream, and then said you're sure you're not dreaming now.",
  mooreSkeptic: "You said Moore's hands answer the skeptic, then took the skeptic's way out anyway.",
  waxMoore: "You couldn't rule out a perfect wax apple, yet you say you can rule out being a brain in a vat.",
  allThree: "You marked all three vat claims true, but they can't all be true together.",
  caveSkeptic: "You'd take one man's word that there's a world outside the cave, but you won't take your own word that you have hands.",
  sunHabit: "The one thing you were completely sure of was that the sun will rise tomorrow. Later you said you have no reason for it, you just expect it.",
  sunCircle: "The one thing you were completely sure of was that the sun will rise tomorrow. Your reason was that the past has been a good guide in the past.",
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
];

// ---------------------------------------------------------------- added chapters

export const checks = {
  head: "Test it",
  intro: "People who practise lucid dreaming use reality checks: small tests that tend to come out wrong in a dream. Try three of them while you're awake.",
  clock: { button: "Look at the clock", awake: "The second hand moves once a second, the way it should.", dream: "The hands are spinning. You can't read the time." },
  page: { button: "Read the page twice", awake: "The same words both times.", dream: "The words changed between readings." },
  pinch: { button: "Pinch yourself (press and hold)", awake: "Ouch. Still here.", dream: "It feels like a pinch. You don't wake up." },
  awakeDone: "Everything passed. You seem to be awake.",
  nowDream: "Now run the same tests inside a dream.",
  enterDream: "Fall asleep",
  dreamDone: "The tests caught this dream. But nothing says a dream has to fail them. A good enough dream could pass every test you can think of.",
  next: "So try a harder test",
};

export const math = {
  ask: "Quick. What is two plus three?",
  submit: "Answer",
  after: (typed: string, shown: string) => `You typed ${typed}. The screen says ${shown}. Which one is right? The demon could have changed the screen, or your memory of what you typed.`,
  note: "That is the scary part of the demon. It doesn't only fake the world around you. It could fake your reasoning too.",
};

export const lab = {
  scan: "Hold on. Something is wrong with the room.",
  head: "The vat",
  body: "This is the modern version, made famous by Hilary Putnam in 1981. Your brain is in a jar of fluid, and a computer sends it exactly the signals your eyes, ears and skin would send. The room on the television is what the brain is experiencing.",
  signalsHead: "You're the scientist. Send it a signal.",
  signals: { fire: ["Put the fire out", "Light the fire"], day: ["Make it daytime", "Make it night"], rain: ["Make it rain", "Stop the rain"], pain: ["A pain in the hand", "A pain in the hand"] },
  signalsNote: "From the inside, each of those would feel completely real. The brain has nothing else to check them against.",
  twist: "Putnam himself argued the story undercuts itself: a brain that had only ever lived in a vat couldn't even think about real vats and real brains, so it couldn't truly say \u201cI am a brain in a vat.\u201d Not everyone agrees.",
  puzzle: "Now the puzzle. Mark each claim true or false.",
  next: "Next: three ways out",
};

export const replies = {
  head: "Three ways out",
  intro: "One of the three claims has to go. Philosophers have tried dropping each one. Try them yourself.",
  moore: {
    head: "Keep your hands",
    who: "G. E. Moore, 1939",
    body: "In a lecture in 1939, Moore held up his hands and offered this as a proof that the outside world exists.",
    hold: "Press and hold to raise a hand",
    lines: ["Here is one hand.", "And here is another.", "So at least two human hands exist.", "So there are things outside my mind."],
    ask: "Does that answer the skeptic?",
    yes: "Yes. I'm surer of my hands than of any clever argument.",
    no: "No. He just ignored the question.",
    afterYes: "That is Moore's move. \u201cHere is a hand\u201d is more certain than any step in the skeptic's argument, so if something has to give, it's the argument.",
    afterNo: "Plenty of philosophers agree. The skeptic asked how he knew, and Moore answered by insisting that he did.",
  },
  closure: {
    head: "Drop the link",
    who: "Fred Dretske, 1970",
    body: "Dretske's example was a zebra at the zoo that might be a cleverly painted mule. Here is Descartes's version: the apple on his table.",
    zoom: "Look closer",
    looks: ["It looks like an apple.", "Red, a little shine, a stalk.", "Even close up, it looks exactly like an apple."],
    ask: "You know it's an apple. Do you know it isn't a perfect wax copy?",
    yes: "Yes",
    no: "No, I couldn't tell",
    afterNo: "Then you know it's an apple without knowing it isn't wax. Dretske says that's fine: you can know something without ruling out every far-fetched alternative.",
    afterYes: "How? A perfect copy would look exactly the same. Dretske's point is that you can still know it's an apple without ruling that out.",
  },
  context: {
    head: "It depends on the stakes",
    who: "Keith DeRose, 1992",
    body: "It's Friday afternoon. You were at the bank two Saturdays ago and it was open. Do you know it will be open tomorrow?",
    slider: "What's riding on it?",
    stakes: ["Nothing much", "A small late fee", "This month's rent", "Your house"],
    verdicts: ["Yes, you know.", "Probably. You know.", "Hmm. You'd better check.", "No. You don't know until you check."],
    seminar: "Now you're in a philosophy class, and someone asks about brains in vats.",
    seminarVerdict: "With the bar that high, you don't know much at all. Back outside, the bar drops and you know you have hands again.",
  },
  pick: "Which way out do you take?",
  options: [
    { stance: "skeptic", text: "Drop claim 1. I don't really know I have hands." },
    { stance: "moore", text: "Drop claim 2. I do know I'm not a brain in a vat." },
    { stance: "closure", text: "Drop claim 3. Knowing I have hands doesn't mean ruling out vats." },
    { stance: "context", text: "None of them is simply true or false. It depends on the standard." },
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
    "Everything you were sure of could be faked.",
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
  body: "Plato asked his readers to imagine people who have been chained in a cave since they were children, facing a wall. Behind them there is a fire. Between the fire and their backs, things are carried past. All they have ever seen is the shadows.",
  you: "You're one of them. You can't turn your head. But something is back there, and you can turn it.",
  start: "Look at the wall",
  drag: "Drag left and right to turn it",
  ask: "What are you looking at?",
  hint: "Turn it slowly. There are three things to find.",
  found: { bird: "A bird.", person: "A person.", tree: "A tree." },
  all: "Three shadows, and you had a name for each one. Now look at what made them.",
  turn: "Turn around",
  quote: "\u201cTo them, I said, the truth would be literally nothing but the shadows of the images.\u201d",
  cite: "Plato, Republic, book VII",
  film: ["It was one thing the whole time.", "So you leave the wall behind.", "And this, at last, is real.", "Isn't it?"],
  twist: "How do you know this isn't another wall?",
  after: "Everyone in the cave was sure too. They were careful, they agreed with each other, and they had names for everything. They were wrong about what they were looking at.",
  story: "In the story, one prisoner gets out, sees the sun, and goes back down to tell the others. Say he comes and tells you.",
  ask2: "Do you believe him?",
  yes: "Yes. He's been there.",
  no: "No. I know what I can see.",
  afterYes: "Then you'd be taking his word for something you have never seen. Most of what you know comes to you that way.",
  afterNo: "Neither do they. In Plato's story the others laugh at him, and say they would put to death anyone who tried to lead them out.",
  next: "Next: the dream",
};

// ---------------------------------------------------------------- tomorrow

export const tomorrow = {
  label: "David Hume, 1748",
  head: "Tomorrow",
  body: "Say your own mind is safe. What about tomorrow? The sun has come up on every day of your life. Does that tell you it will come up again?",
  wait: "Wait for morning",
  again: "Wait for the next one",
  hold: "Press and hold to let the days go by",
  mornings: (n: number) => (n === 1 ? "morning" : "mornings"),
  odds: "Odds that the sun comes up tomorrow",
  rule: "Pierre-Simon Laplace had a rule for this. Every sunrise you see adds one to the odds of the next.",
  laplace: "He took history to be five thousand years old. That is 1,826,213 sunrises, so he put the odds of one more at 1,826,214 to one.",
  life: "A long human life",
  one: "Wait for one more",
  never: "Nothing you had seen ruled this out.",
  quote: "\u201cThat the sun will not rise to-morrow is no less intelligible a proposition, and implies no more contradiction than the affirmation, that it will rise.\u201d",
  cite: "Hume, An Enquiry Concerning Human Understanding, IV",
  chicken: "Bertrand Russell's version is about a chicken. A man has fed it every day of its life, so every morning it is surer that he is bringing food. One morning he wrings its neck instead.",
  ask: "So why do you expect the sun tomorrow?",
  reasons: [
    { id: "past", text: "Because it has always risen before.", reply: "That uses the past to vouch for the future, and whether the past can do that is the question. You've gone round in a circle." },
    { id: "laws", text: "Because the laws of physics say so.", reply: "And how do you know the laws will still hold tomorrow? Because they always have. It's the same step again." },
    { id: "habit", text: "I can't give a reason. I just do.", reply: "That was Hume's answer too. We expect the sun out of habit. No argument stands behind it, and we could not live without it." },
  ] as { id: "past" | "laws" | "habit"; text: string; reply: string }[],
  quote2: "\u201cCustom, then, is the great guide of human life.\u201d",
  cite2: "Hume, An Enquiry Concerning Human Understanding, V",
  dawn: "There it is. That's 1,826,214.",
  next: "Next: the vat",
};
export type SunReason = "past" | "laws" | "habit";

export const credits = [
  "Music by Scott Buckley (www.scottbuckley.com.au), released under CC BY 4.0: Titan, Adrift Among Infinite Stars, Shadows and Dust, Passage of Time, Midvinter, Reverie, Monomyth: The Encounter, Time and Space, Aurora, Hymn to the Dawn, Race the Sun, Uprising, Decoherence, Stars in Her Skies, Last and First Light. Cut to length for this page.",
  "The sun is real footage from NASA's Solar Dynamics Observatory, 19 July and 31 August 2012. Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of Helioviewer.org.",
  "The Earth is NASA's Blue Marble and Black Marble. Its clouds are thirteen real days in March 2022, from the VIIRS instrument on Suomi NPP, by way of NASA Worldview.",
  "The stars are NASA's Deep Star Maps (NASA Goddard Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC). The galaxy from above is by NASA/JPL-Caltech/ESO/R. Hurt.",
  "The moon is NASA's CGI Moon Kit, from Lunar Reconnaissance Orbiter photographs. The brain is the fsaverage cortex from FreeSurfer, an average of MRI scans. The hands are the generic hand models from the WebXR Input Profiles project (MIT).",
  "The map in the study is by Henricus Hondius, printed in Amsterdam in 1641 (Library of Congress, Geography and Map Division). The rug is a Star Ushak carpet, from a photograph by The Metropolitan Museum of Art (open access).",
  "Models, rock and the view from the cave are from Poly Haven (CC0). Fire, cave, wind, clock and water recordings by Joseph Sardin, BigSoundBank (CC0). Orchestra hits from VSCO 2 Community Edition (CC0), harp from tonejs-instruments (CC BY 3.0), small sounds by Kenney (CC0).",
];
