// shop between stages

const CARD_PRICE = 10;
const MAX_DECK_CARDS = 10;
const OFFER_COUNT = 3;
let offers = [];

// specials cost more and only last one stage
const SPECIAL_PRICE = 15;
const MAX_SPECIALS = 3;
const SPECIAL_OFFER_COUNT = 3;
let specialOffers = [];

// [INFO] Opening and closing

function showGameScreen() {
  document.body.classList.add("in-game");
  playGameMusic();
}

function openShop() {
  document.body.classList.remove("in-game");
  // pausegamemusic();  //  TODO: commented out because of creative choice
  const ownedIds = game.deck.map((card) => card.id);
  const available = CARD_LIBRARY.filter((card) => !ownedIds.includes(card.id)); // no duplicates
  offers = shuffle(available).slice(0, OFFER_COUNT);
  specialOffers = shuffle(SPECIAL_LIBRARY).slice(0, SPECIAL_OFFER_COUNT);
  renderShop();
}

// [INFO] Buying

// one of each special, max MAX_SPECIALS total
function canBuySpecial(special) {
  return (
    game.specials.length < MAX_SPECIALS &&
    game.money >= SPECIAL_PRICE &&
    !game.specials.some((held) => held.id === special.id)
  );
}

function buySpecial(index) {
  const special = specialOffers[index];
  if (!special || !canBuySpecial(special)) return;
  game.specials.push(special);
  game.money -= SPECIAL_PRICE;
  specialOffers.splice(index, 1);
  renderShop();
}

function buyCard(index) {
  if (game.deck.length >= MAX_DECK_CARDS || game.money < CARD_PRICE) return;
  game.deck.push(offers.splice(index, 1)[0]);
  game.money -= CARD_PRICE;
  renderShop();
}

// [INFO] Drawing

function renderShop() {
  $("shopStage").textContent = `STAGE ${game.stage}`;
  $("moneyValue").textContent = game.money;
  $("shopHealthFill").style.width = `${(game.hp / game.maxHp) * 100}%`;
  $("shopHealthText").textContent = `${game.hp} / ${game.maxHp} HP`;
  $("ownedCount").textContent = `${game.deck.length} / ${MAX_DECK_CARDS} cards`;
  $("mathShopInfo").textContent =
    `math cards $${CARD_PRICE} · orange SPECIAL cards $${SPECIAL_PRICE}, one stage only`;

  // always 10 slots, empty ones stay blank
  $("ownedGrid").innerHTML = Array.from({ length: MAX_DECK_CARDS }, (_, i) => {
    const card = game.deck[i];
    return `<button class="owned-slot ${card ? "filled" : ""}" disabled>
      ${card ? cardArtwork(card) : ""}</button>`;
  }).join("");

  const cannotBuy =
    game.deck.length >= MAX_DECK_CARDS || game.money < CARD_PRICE;
  const mathHTML = offers
    .map(
      (card, i) => `<button class="shop-offer" data-buy="${i}"
        title="Buy ${card.op}${card.value} for $${CARD_PRICE}" ${cannotBuy ? "disabled" : ""}>
        ${cardArtwork(card)}<span class="price">$ ${CARD_PRICE}</span></button>`,
    )
    .join("");

  // specials go in the same row so nothing needs scrolling
  const specialHTML = specialOffers
    .map(
      (
        special,
        i,
      ) => `<button class="shop-offer special-offer" data-buy-special="${i}"
        title="${special.name}: ${special.info}" ${canBuySpecial(special) ? "" : "disabled"}>
        <div class="art"><span class="glyph">${special.glyph}</span>
        <span class="special-name">${special.name}</span></div>
        <span class="price">$ ${SPECIAL_PRICE}</span></button>`,
    )
    .join("");
  $("shopOffers").innerHTML = mathHTML + specialHTML;

  const held =
    game.specials.map((special) => special.name).join(", ") || "none";
  $("shopNotice").textContent =
    `Specials (${game.specials.length}/${MAX_SPECIALS}): ${held}`;
}

// [INFO] Clicks

// one handler for every offer, buttons carry their index in data-*
$("shopOffers").onclick = (event) => {
  const card = event.target.closest("[data-buy]");
  if (card) buyCard(Number(card.dataset.buy));
  const special = event.target.closest("[data-buy-special]");
  if (special) buySpecial(Number(special.dataset.buySpecial));
};

$("shopGo").onclick = () => {
  game.stage++;
  beginStage();
};
