// animation + sound. looks are in style.css, this just kicks things off and waits

const FLY_TIME = 150; // ms
const FLASH_TIME = 100;

const rejectSound = new Audio("assets/sounds/rejected.mp3");
const acceptedSound = new Audio("assets/sounds/accepted.mp3");
const zeroSound = new Audio("assets/sounds/zero.mp3");
const damageSound = new Audio("assets/sounds/damage.mp3");
const counterSound = new Audio("assets/sounds/counter.mp3");
counterSound.volume = 0.5; // plays constantly, keep it quiet

const gameMusic = new Audio("assets/music/music.mp3");
gameMusic.loop = true;
gameMusic.volume = 0.3;
const soundEffects = [
  rejectSound,
  acceptedSound,
  zeroSound,
  damageSound,
  counterSound,
];

function readMute(key) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false; // private mode etc
  }
}

function saveMute(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // cant do anything about it :shrug:
  }
}

let audioMuted = readMute("zeroMuted");
let musicMuted = readMute("zeroMusicMuted");
let musicWanted = false; // should be playing, even if muted right now

function playGameMusic() {
  musicWanted = true;
  if (!musicMuted) gameMusic.play().catch(() => {}); // autoplay can fail before first click
}

function pauseGameMusic() {
  musicWanted = false;
  gameMusic.pause();
}

function updateMuteButton(id, muted, icon, mutedIcon, label) {
  const button = $(id);
  button.querySelector("img").src =
    "assets/icons/" + (muted ? mutedIcon : icon);
  button.setAttribute("aria-pressed", String(muted));
  button.setAttribute("aria-label", (muted ? "Unmute " : "Mute ") + label);
  button.title = button.getAttribute("aria-label");
}

function applyMute() {
  soundEffects.forEach((audio) => (audio.muted = audioMuted));
  updateMuteButton(
    "muteButton",
    audioMuted,
    "sound.png",
    "muted.png",
    "sound effects",
  );
}

function applyMusicMute() {
  gameMusic.muted = musicMuted;
  updateMuteButton(
    "musicMuteButton",
    musicMuted,
    "music.png",
    "music-muted.png",
    "music",
  );
  if (musicMuted) gameMusic.pause();
  else if (musicWanted) playGameMusic();
}

$("muteButton").addEventListener("click", () => {
  audioMuted = !audioMuted;
  saveMute("zeroMuted", audioMuted);
  applyMute();
});
$("musicMuteButton").addEventListener("click", () => {
  musicMuted = !musicMuted;
  saveMute("zeroMusicMuted", musicMuted);
  applyMusicMute();
});
// any click kicks the music if autoplay blocked it earlier
document.addEventListener("click", () => {
  if (musicWanted && !musicMuted && gameMusic.paused) playGameMusic();
});
applyMute();
applyMusicMute();

function wait(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

// copy of the card flies to the counter. accepted = vanishes, rejected = flies back
async function flyCardToCounter(card, accepted) {
  const cardBox = card.getBoundingClientRect();
  const counter = activeCounterElement();
  const counterBox = counter.getBoundingClientRect();

  const copy = card.cloneNode(true);
  copy.classList.add("flying-card");
  copy.style.left = cardBox.left + "px";
  copy.style.top = cardBox.top + "px";
  copy.style.width = cardBox.width + "px";
  copy.style.height = cardBox.height + "px";
  copy.style.setProperty("--fly-time", FLY_TIME + "ms");

  // centre to centre
  const dx =
    counterBox.left + counterBox.width / 2 - (cardBox.left + cardBox.width / 2);

  const dy =
    counterBox.top + counterBox.height / 2 - (cardBox.top + cardBox.height / 2);

  copy.style.setProperty("--dx", dx + "px");
  copy.style.setProperty("--dy", dy + "px");

  document.body.append(copy);
  card.style.visibility = "hidden";
  copy.getBoundingClientRect(); // forces reflow, otherwise no animation

  copy.classList.add("arrive");
  await wait(FLY_TIME);

  const flash = accepted ? "counter-hit" : "counter-reject";
  counter.classList.add(flash);

  setTimeout(() => counter.classList.remove(flash), 260);

  if (accepted) {
    document.body.classList.add("flash-white");

    acceptedSound.currentTime = 0;
    acceptedSound.play().catch((error) => console.log("Sound failed:", error));

    copy.classList.add("vanish");
    await wait(FLASH_TIME);

    document.body.classList.remove("flash-white");
  } else {
    copy.classList.remove("arrive");
    await wait(FLY_TIME);

    rejectSound.currentTime = 0;
    rejectSound.play().catch((error) => console.log("Sound failed:", error));

    card.style.visibility = "";
  }

  copy.remove();
}

function playZeroSound() {
  zeroSound.currentTime = 0;
  zeroSound.play().catch((error) => console.log("Sound failed:", error));
}

function playCounterSound() {
  counterSound.currentTime = 0;
  counterSound.play().catch((error) => console.log("Sound failed:", error));
}

// [INFO] damage

// one particle per HP lost, counter drains into the health bar
async function animateStageDamage(from, to) {
  const body = document.body;
  const bar = document.querySelector(".health-track");
  const label = $("hpLabel");
  const fill = $("hpFill");
  const lost = from - to;

  body.classList.add("damage-scene"); // fades the rest of the UI
  await wait(450);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let shown = from; // hp the player sees, drops as particles land

  const update = () => {
    label.textContent = shown;
    fill.style.width = `${(100 * shown) / game.maxHp}%`;
  };

  // more damage = faster stream
  const interval = Math.min(115, 1300 / Math.max(1, lost));

  const flights = [];

  for (let i = 0; i < lost; i++) {
    // active counter drains first, then the twins one
    const queued = game.counter === 0 && game.queued !== null;

    const counter = queued ? $("counterB") : activeCounterElement();

    const source = counter.getBoundingClientRect();
    const target = bar.getBoundingClientRect();

    const particle = document.createElement("span");
    particle.className = "damage-particle";

    // random spots so it doesn't look like a laser
    const x = source.left + source.width * (0.25 + Math.random() * 0.5);

    const y = source.bottom - 8;

    const endX = target.left + target.width * (0.12 + Math.random() * 0.76);

    particle.style.left = `${x}px`;
    particle.style.top = `${y}px`;

    particle.style.setProperty("--particle-size", `${5 + Math.random() * 7}px`);

    body.append(particle);

    const key = queued ? "queued" : "counter";

    // mutates game state directly, so game.counter is 0 once this is done
    game[key] -= Math.sign(game[key]);

    counter.textContent = game[key];

    counter.classList.toggle("zero", game[key] === 0);

    playCounterSound();

    flights.push(
      (async () => {
        const flight = particle.animate(
          [
            {
              transform: "translate(0, 0) scale(0.6)",
              opacity: 0,
            },
            {
              transform: `translate(
                ${(endX - x) * 0.35}px,
                ${(target.top - y) * 0.35}px
              ) scale(1)`,
              opacity: 1,
            },
            {
              transform: `translate(
                ${endX - x}px,
                ${target.top + target.height / 2 - y}px
              ) scale(0.5)`,
              opacity: 1,
            },
          ],
          {
            duration: reduced ? 1 : 420,
            easing: "ease-in",
            fill: "forwards",
          },
        );

        await flight.finished;

        damageSound.currentTime = 0;

        damageSound
          .play()
          .catch((error) => console.log("Sound failed:", error));

        particle.remove();

        shown--;
        update();

        bar.animate(
          [{ filter: "brightness(2.2)" }, { filter: "brightness(1)" }],
          { duration: 180 },
        );

        label.animate([{ color: "#FF8C47" }, { color: "#fff" }], {
          duration: 220,
        });
      })(),
    );

    await wait(reduced ? 15 : interval);
  }

  await Promise.all(flights);
  await wait(400);
}

// [INFO] counter ticking

const COUNTER_TICK_MS = 65;
const COUNTER_MAX_STEPS = 60; // cap so big jumps don't take forever

// visual only, never touches game state. one cancellable job per element
const counterAnimations = new Map();
function setCounterDisplay(element, target, immediate = false) {
  const old = counterAnimations.get(element);
  if (!immediate && old && old.target === target) return old.promise;
  if (old) old.cancelled = true;
  const from = Number(element.textContent);
  const paint = (value) => {
    element.textContent = value;
    element.classList.toggle("zero", value === 0);
  };
  if (immediate || !Number.isFinite(from) || from === target) {
    paint(target);
    counterAnimations.delete(element);
    return Promise.resolve();
  }
  const job = { target, cancelled: false };
  counterAnimations.set(element, job);
  job.promise = (async () => {
    const distance = Math.abs(target - from);
    const steps = Math.min(distance, COUNTER_MAX_STEPS);
    for (let i = 1; i <= steps; i++) {
      // delay grows each step so it eases out at the end
      await wait(15 + 135 * Math.pow(i / steps, 3));
      if (job.cancelled) return;
      const value =
        i === steps
          ? target
          : from +
            Math.sign(target - from) * Math.floor((distance * i) / steps);
      paint(value);
      if (!audioMuted) playCounterSound();
    }
    if (counterAnimations.get(element) === job)
      counterAnimations.delete(element);
  })();
  return job.promise;
}

async function finishCounterAnimations() {
  await Promise.all([...counterAnimations.values()].map((job) => job.promise));
}
