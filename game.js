// game controller. stage -> play cards -> zero = shop, stuck = damage

let game;
let busy = false; // true while a card is flying, ignore clicks

function newRun() {
  game = {
    stage: 1,
    hp: 30,
    maxHp: 30,
    score: 0,
    cardsUsed: 0,
    cardsDealt: 0,
    money: 0,
    counter: 0,
    queued: null, // twins: 2nd counter waiting for the first
    stageType: "normal",
    hand: [],
    specials: [],
    history: [], // counter before each change, for Revert
    lastCard: null, // for Repeat
    deck: STARTING_DECK_IDS.map((id) => CARD_LIBRARY.find((c) => c.id === id)),
  };
  beginStage();
}

function beginStage() {
  const type = pickStageType(game.stage);
  const stage = makeStage(game.deck, game.stage, type);
  game.stageType = type;
  game.counter = stage.counter;
  game.queued = stage.queued;
  game.hand = stage.hand;
  game.cardsUsed = 0;
  game.cardsDealt = stage.hand.length;
  game.history = [];
  game.lastCard = null;
  // debug only, wipes whatever you bought
  if (DEBUG_GIVE_SPECIALS)
    game.specials = shuffle(SPECIAL_LIBRARY).slice(0, MAX_SPECIALS);
  busy = false;
  closeDialog();
  showGameScreen();
  showMessage(STAGE_TYPES[type].rule);
  render(true);
}

// [INFO] drawing

function showMessage(message) {
  $("message").textContent = message;
}

// card art is optional, assets/cards/add-1.png etc. no png = show the number
const hasArtwork = new Set();

function artworkName(card) {
  const names = { "+": "add", "-": "subtract", "÷": "divide", "×": "multiply" };
  return `${names[card.op]}-${card.value}`;
}

function cardArtwork(card) {
  const name = artworkName(card);
  if (hasArtwork.has(name)) {
    return `<div class="art"><img src="assets/cards/${name}.png" alt=""></div>`;
  }
  return `<div class="art"><span class="glyph">${card.op}${card.value}</span></div>`;
}

// preload to see which pngs exist, redraw as they come in
for (const card of CARD_LIBRARY) {
  const image = new Image();
  image.onload = () => {
    hasArtwork.add(artworkName(card));
    if (!game || busy) return; // don't redraw mid-flight
    render();
    if (!document.body.classList.contains("in-game")) renderShop();
  };
  image.src = `assets/cards/${artworkName(card)}.png`; // missing file just never fires onload
}

function handCardHTML(card, index) {
  const distance = index - (game.hand.length - 1) / 2;
  const angle = distance * Math.min(8, 40 / game.hand.length);
  const lift = Math.abs(distance) * Math.min(10, 50 / game.hand.length);
  return `<button class="game-card" style="--angle:${angle}deg;--lift:${lift}px"
    data-index="${index}" aria-label="${card.op} ${card.value}">
    ${cardArtwork(card)}</button>`;
}

function render(immediate = false) {
  $("stageLabel").textContent = `Stage ${game.stage} / ${TOTAL_STAGES}`;
  $("scoreLabel").textContent = game.score;
  renderCounters(immediate);
  $("hpLabel").textContent = game.hp;
  $("hpFill").style.width = `${(100 * game.hp) / game.maxHp}%`;
  $("hand").innerHTML = game.hand.map(handCardHTML).join("");
  $("hand").classList.toggle("crowded", game.hand.length > 7);

  document.body.dataset.stage = game.stageType;
  $("stageGoal").textContent = STAGE_TYPES[game.stageType].label;
  document.querySelector(".counter-note").textContent =
    game.stageType === "normal"
      ? "REACH ZERO"
      : `${STAGE_TYPES[game.stageType].label} · REACH ZERO`;
  $("specials").innerHTML = game.specials.map(specialHTML).join("");
}

// game.counter is always the active one, game.queued is the one waiting.
// in twins the active one is bright and the other is faded
function renderCounters(immediate = false) {
  const twins = game.stageType === "twins";
  const secondActive = twins && game.queued === null;

  const left = secondActive ? 0 : game.counter;
  const right = secondActive ? game.counter : game.queued;

  setCounterDisplay($("counter"), left, immediate);
  $("counter").classList.toggle("faded", secondActive);

  $("counterB").hidden = !twins;
  if (twins) setCounterDisplay($("counterB"), right, immediate);
  else setCounterDisplay($("counterB"), "", true);
  $("counterB").classList.toggle("faded", twins && !secondActive);
}

function activeCounterElement() {
  const secondActive = game.stageType === "twins" && game.queued === null;
  return $(secondActive ? "counterB" : "counter");
}

function specialHTML(special, index) {
  // in-effect = passive, dim = can't use right now
  const state = special.passive
    ? "in-effect"
    : canUseSpecial(special)
      ? ""
      : "dim";
  return `<button class="special-card ${state}" data-special="${index}"
    title="${special.name}: ${special.info}" aria-label="${special.name}: ${special.info}">
    <span class="glyph">${special.glyph}</span>
    <span class="special-name">${special.name}</span></button>`;
}

// [INFO] playing cards

$("hand").onclick = (event) => {
  const button = event.target.closest("[data-index]");
  if (button) playCard(Number(button.dataset.index));
};

// hover tilt + shine
$("hand").addEventListener("pointermove", (event) => {
  const card = event.target.closest(".game-card");
  if (!card) return;
  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5; // -0.5 .. 0.5
  const y = (event.clientY - box.top) / box.height - 0.5;
  card.style.setProperty("--tilt-y", x * 30 + "deg");
  card.style.setProperty("--tilt-x", y * -30 + "deg");
  card.style.setProperty("--shine-x", (x + 0.5) * 100 + "%");
  card.style.setProperty("--shine-y", (y + 0.5) * 100 + "%");
});

$("hand").addEventListener("pointerout", (event) => {
  const card = event.target.closest(".game-card");
  // pointerout also fires when moving between the card's children
  if (!card || card.contains(event.relatedTarget)) return;
  card.style.removeProperty("--tilt-x");
  card.style.removeProperty("--tilt-y");
  card.style.removeProperty("--shine-x");
  card.style.removeProperty("--shine-y");
});

async function playCard(index) {
  if (busy) return;
  const card = game.hand[index];
  if (!card) return;
  const result = applyMath(game.counter, card); // null = ÷ doesn't divide evenly
  const element = $("hand").children[index];

  busy = true;
  if (result === null) {
    showMessage(`${game.counter} ÷ ${card.value} is not a whole number.`);
    await flyCardToCounter(element, false);
    busy = false;
  } else {
    await flyCardToCounter(element, true);
    game.hand.splice(index, 1);
    game.cardsUsed++;
    const note = await commitCard(card, result);
    if (note) showMessage(note);
    render();
    busy = false;
  }
  checkStageEnd();
}

// the only place a card actually changes the counter (hand cards + Repeat both use it)
async function commitCard(card, result) {
  saveSnapshot();
  game.lastCard = card;
  const notes = [];

  const next = game.stageType === "mood" ? 0 - result : result;
  game.counter = next;
  if (game.stageType === "mood" && game.counter !== 0) {
    notes.push(`Mood swing! The counter flipped to ${game.counter}.`);
  }

  if (game.stageType === "toxic" && card.op === "+") {
    const damage = takeDamage(card.value * TOXIC_DAMAGE_PER_POINT);
    notes.push(`Toxic! The +${card.value} cost you ${damage} HP.`);
  }

  // twins: first one hit zero, swap in the second
  if (game.counter === 0 && game.queued !== null) {
    game.counter = game.queued;
    game.queued = null;
    notes.push(`First counter cleared! The next counter is ${game.counter}.`);
  }
  return notes.join(" ");
}

function saveSnapshot() {
  game.history.push({ counter: game.counter, queued: game.queued });
}

// all damage goes through here so Shield works. returns what was actually taken
function takeDamage(amount) {
  let damage = amount;
  if (game.specials.some((special) => special.kind === "shield")) {
    // ceil function so shield always saves at least 1
    damage = amount - Math.ceil((amount * SHIELD_PERCENT) / 100);
  }
  game.hp = Math.max(0, game.hp - damage);
  return damage;
}

function checkStageEnd() {
  if (game.hp === 0) return gameOver("You ran out of HP.");
  if (game.counter === 0 && game.queued === null) return clearStage();

  const canPlay = game.hand.some(
    (card) => applyMath(game.counter, card) !== null,
  );
  if (canPlay) return;
  if (game.specials.some(canUseSpecial)) {
    showMessage("No card can be played. Try a special card!");
    return;
  }
  // empty hand/only ÷ cards that don't fit
  failStage();
}

async function gameOver(reason) {
  busy = true;
  await finishCounterAnimations();
  pauseGameMusic();
  showDialog(
    "Game Over",
    `<p>${reason}</p><p>Final score: <b>${game.score}</b></p>`,
    [{ text: "Play again", action: newRun }],
  );
}

// [INFO] specials

$("specials").onclick = (event) => {
  const button = event.target.closest("[data-special]");
  if (button) useSpecial(Number(button.dataset.special));
};

function canUseSpecial(special) {
  if (special.kind === "flip") return game.counter !== 0;
  if (special.kind === "revert") return game.history.length > 0;
  if (special.kind === "repeat") {
    return (
      game.lastCard !== null && applyMath(game.counter, game.lastCard) !== null
    );
  }
  if (special.kind === "extra") return true;
  return false; // shield
}

function whyNotSpecial(special) {
  if (special.kind === "shield")
    return "The Shield is always on while you hold it.";
  if (special.kind === "revert") return "Nothing to revert yet.";
  if (special.kind === "repeat") {
    if (game.lastCard === null)
      return "Play a card first, then you can repeat it.";
    return `${game.counter} ${game.lastCard.op} ${game.lastCard.value} does not work here.`;
  }
  return "You cannot use that right now.";
}

async function useSpecial(index) {
  if (busy) return;
  const special = game.specials[index];
  if (!special) return;
  if (!canUseSpecial(special)) {
    showMessage(whyNotSpecial(special));
    return;
  }

  busy = true;
  let note = "";
  if (special.kind === "flip") {
    saveSnapshot();
    game.counter = 0 - game.counter;
    note = `Flip! The counter is now ${game.counter}.`;
  } else if (special.kind === "revert") {
    const before = game.history.pop();
    game.counter = before.counter;
    game.queued = before.queued;
    note = `Revert! The counter is back to ${game.counter}.`;
  } else if (special.kind === "repeat") {
    const card = game.lastCard;
    note = "Repeat! " + (await commitCard(card, applyMath(game.counter, card)));
  } else if (special.kind === "extra") {
    // random from the whole library, not just your deck
    for (let i = 0; i < EXTRA_CARDS; i++) game.hand.push(random(CARD_LIBRARY));
    game.cardsDealt += EXTRA_CARDS;
    note = `${EXTRA_CARDS} extra cards added to your hand for this stage.`;
  }

  game.specials.splice(index, 1); // used up
  flashCounter();
  showMessage(note.trim());
  render();
  busy = false;
  checkStageEnd();
}

function flashCounter() {
  const counter = activeCounterElement();
  counter.classList.add("counter-hit");
  setTimeout(() => counter.classList.remove("counter-hit"), 260);
  acceptedSound.currentTime = 0;
  acceptedSound.play().catch((error) => console.log("Sound failed:", error));
}

// [INFO] ending a stage

// base + stage bonus + efficiency (share of dealt cards you didn't use)
function stageScore() {
  const used = game.cardsUsed / Math.max(1, game.cardsDealt);
  const efficiency = REVERSE_SCORING ? used : 1 - used;
  return (
    100 +
    game.stage * 25 +
    Math.round(HAND_SIZE * CARD_SCORE_BONUS * efficiency)
  );
}

async function clearStage() {
  busy = true;
  await finishCounterAnimations();
  playZeroSound();
  game.specials = [];
  game.score += stageScore();
  render();
  if (game.stage === TOTAL_STAGES) {
    showDialog(
      "You reached ZERO!",
      `<p>All ${TOTAL_STAGES} stages cleared! Final score: <b>${game.score}</b></p>`,
      [{ text: "New run", action: newRun }],
    );
    return;
  }
  goToShop();
}

// stuck: take damage equal to how far you are from zero (both counters in twins)
async function failStage() {
  if (busy) return;
  busy = true;
  await finishCounterAnimations();
  const distance =
    Math.abs(game.counter) + (game.queued === null ? 0 : Math.abs(game.queued));
  const oldHp = game.hp;
  takeDamage(distance); // shield still counts, specials get cleared after
  const finalHp = game.hp;
  await animateStageDamage(oldHp, finalHp);
  game.specials = [];
  render(true);
  if (game.hp === 0 || game.stage === TOTAL_STAGES) {
    pauseGameMusic();
    const title = game.hp === 0 ? "Game Over" : "Final stage failed";
    showDialog(title, `<p>Final score: <b>${game.score}</b></p>`, [
      { text: "Play again", action: newRun },
    ]);
  } else {
    goToShop();
  }
  document.body.classList.remove("damage-scene");
}

function goToShop() {
  game.money += 30;
  closeDialog();
  openShop();
}

// [INFO] dialog

// buttons: [{ text, action }]
function showDialog(title, content, buttons) {
  $("dialog").innerHTML =
    `<h2>${title}</h2>${content}<div class="actions"></div>`;
  const actions = $("dialog").querySelector(".actions");
  for (const choice of buttons) {
    const button = document.createElement("button");
    button.textContent = choice.text;
    button.onclick = choice.action;
    actions.append(button);
  }
  $("overlay").classList.add("open");
}

function closeDialog() {
  $("overlay").classList.remove("open");
}

newRun();
