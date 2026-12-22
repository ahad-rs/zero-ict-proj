// card data + small helpers, no game logic in here

const $ = (id) => document.getElementById(id);

// [INFO] Settings

const TOTAL_STAGES = 10;
const HAND_SIZE = 5;
const REVERSE_SCORING = false; // true for reward using MORE cards instead of less (sir musab ka idea hai ye)
const CARD_SCORE_BONUS = 50; // max efficiency bonus per card

// [INFO] Cards

// + and - go 1-9, ÷ goes 2-7
const CARD_LIBRARY = [];
for (let value = 1; value <= 9; value++) {
  CARD_LIBRARY.push({ id: "+" + value, op: "+", value: value });
  CARD_LIBRARY.push({ id: "-" + value, op: "-", value: value });
}
for (let value = 2; value <= 7; value++) {
  CARD_LIBRARY.push({ id: "÷" + value, op: "÷", value: value });
}
// only one multiply card, for spice
CARD_LIBRARY.push({ id: "×2", op: "×", value: 2 });

const STARTING_DECK_IDS = ["-2", "-3", "-5", "+1", "÷2", "÷3"];

function random(array) {
  return array[Math.floor(Math.random() * array.length)];
}

// copy, original stays as is
function shuffle(array) {
  const copy = array.slice();
  // fisher-yates
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// returns the new counter, or null if a ÷ leaves a fraction. callers must check
function applyMath(counter, card) {
  if (card.op === "+") return counter + card.value;
  if (card.op === "-") return counter - card.value;
  if (card.op === "×") return counter * card.value;
  if (counter % card.value !== 0) return null;
  return counter / card.value;
}

// [INFO] Stage generator

// stages are built backwards from 0 so they're always winnable:
// undo the solution cards from 0 and whatever you land on is the start

// which number turns into `number` when this card is played?
function undoCard(number, card) {
  if (card.op === "+") return number - card.value;
  if (card.op === "-") return number + card.value;
  if (card.op === "×") {
    return number % card.value === 0 ? number / card.value : null;
  }
  return number * card.value; // undoing ÷
}

// the start value we'd like, grows with the stage
function targetCounter(stage) {
  return 8 + stage * 2 + Math.floor(Math.random() * 5);
}

// [INFO] Special cards

// last one stage: buy in shop, use next stage, gone
const SPECIAL_LIBRARY = [
  {
    id: "shield",
    kind: "shield",
    name: "Shield",
    glyph: "-20%",
    passive: true, // works by itself, can't be clicked
    info: "Take 20% less damage this stage. Works as long as you hold it.",
  },
  {
    id: "flip",
    kind: "flip",
    name: "Flip",
    glyph: "±",
    info: "Flip the sign of the counter.",
  },
  {
    id: "revert",
    kind: "revert",
    name: "Revert",
    glyph: "↩",
    info: "Put the counter back to its previous value.",
  },
  {
    id: "repeat",
    kind: "repeat",
    name: "Repeat",
    glyph: "↻",
    info: "Play the last card you played again.",
  },
  {
    id: "extra",
    kind: "extra",
    name: "+5 Cards",
    glyph: "+5",
    info: "Add 5 random cards to your hand for this stage.",
  },
];
// TODO: the info text above hardcodes 20 and 5, build it from these instead
const SHIELD_PERCENT = 20;
const EXTRA_CARDS = 5;

// [INFO] Special stages

const STAGE_TYPES = {
  normal: {
    label: "Goal 0",
    rule: "Use your cards to bring the counter to zero.",
  },
  twins: {
    label: "TWINS",
    rule: "TWINS: bring the first counter to zero to unlock the second one.",
  },
  toxic: {
    label: "TOXIC",
    rule: "TOXIC: every + card you play damages you.",
  },
  mood: {
    label: "MOOD SWING",
    rule: "MOOD SWING: the counter flips its sign after every card.",
  },
};
const SPECIAL_STAGE_TYPES = ["twins", "toxic", "mood"];
const FIRST_SPECIAL_STAGE = 2;
const SPECIAL_STAGE_CHANCE = 0.45; // from stage 2 on
const TOXIC_DAMAGE_PER_POINT = 1; // +3 card = 3 damage

// testing only, set back to null / false before release
const DEBUG_STAGE_TYPE = null; // "twins" | "toxic" | "mood" forces every stage
const DEBUG_GIVE_SPECIALS = false; // 3 random specials every stage

function pickStageType(stage) {
  if (DEBUG_STAGE_TYPE) return DEBUG_STAGE_TYPE;
  if (stage < FIRST_SPECIAL_STAGE) return "normal";
  if (Math.random() >= SPECIAL_STAGE_CHANCE) return "normal";
  return random(SPECIAL_STAGE_TYPES);
}

// [INFO] Building stages

// mood flips after every card, so going backwards: flip first, then undo
function undoMoodCard(number, card) {
  return undoCard(0 - number, card); // 0 - n so zero never turns into -0
}

// undo a list of cards from 0, returns where we end up (null if one can't be undone)
function undoAll(cards, undo) {
  let counter = 0;
  for (const card of cards) {
    counter = undo(counter, card);
    if (counter === null) return null;
  }
  return counter;
}

// solution cards + filler up to HAND_SIZE
function dealHand(solution, rest) {
  const filler = rest.slice(0, HAND_SIZE - solution.length);
  return shuffle(solution.concat(filler));
}

// two small counters, each with its own cards from the deck
function makeTwinStage(deck, stage) {
  const target = Math.round(targetCounter(stage) / 2); // each one is half size
  let best = null;

  // try lots of random sets, keep the closest to target
  for (let attempt = 0; attempt < 300 || best === null; attempt++) {
    const cards = shuffle(deck);
    const countA = 2 + Math.floor(Math.random() * 2);
    const countB = Math.min(
      2 + Math.floor(Math.random() * 2),
      HAND_SIZE - countA,
    );
    const solutionA = cards.slice(0, countA);
    const solutionB = cards.slice(countA, countA + countB);

    const a = undoAll(solutionA, undoCard);
    const b = undoAll(solutionB, undoCard);
    if (a === null || b === null || a === 0 || b === 0) continue; // starting at 0 is boring

    const miss = Math.abs(a - target) + Math.abs(b - target);
    if (best === null || miss < best.miss) {
      best = {
        a,
        b,
        miss,
        solutionA,
        solutionB,
        rest: cards.slice(countA + countB),
      };
    }
    if (miss === 0) break;
  }

  const solution = best.solutionA.concat(best.solutionB);
  return {
    counter: best.a,
    queued: best.b,
    hand: dealHand(solution, best.rest),
  };
}

// returns { counter, queued, hand }. queued is only set for twins
function makeStage(deck, stage, type = "normal") {
  if (type === "twins") return makeTwinStage(deck, stage);

  const undo = type === "mood" ? undoMoodCard : undoCard;
  const target = targetCounter(stage);
  let best = null;

  for (let attempt = 0; attempt < 300 || best === null; attempt++) {
    const cards = shuffle(deck);
    const count = 2 + Math.floor(Math.random() * (HAND_SIZE - 1)); // 2-5 solution cards
    const solution = cards.slice(0, count);

    const counter = undoAll(solution, undo);
    if (counter === null || counter === 0) continue;

    const isCloser =
      best === null ||
      Math.abs(counter - target) < Math.abs(best.counter - target);
    if (isCloser) best = { counter, solution, rest: cards.slice(count) };
    if (counter === target) break;
  }

  return {
    counter: best.counter,
    queued: null,
    hand: dealHand(best.solution, best.rest),
  };
}
