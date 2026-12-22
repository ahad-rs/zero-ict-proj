// shell (index.html): owns the bg video + nav bar, game and pages live in iframes
// url hash picks the page (#faq) so back/refresh/shared links work

(() => {
  const root = new URL(".", document.currentScript.src);

  // "play" = game.html. new page: add a line here + pages/<slug>.html
  const PAGES = [
    { slug: "play", title: "Play" },
    { slug: "how-to-play", title: "How to play" },
    { slug: "cards", title: "Cards" },
    { slug: "stages", title: "Stages" },
    { slug: "shop", title: "Shop" },
    { slug: "scoring", title: "Scoring" },
    { slug: "health", title: "Health" },
    { slug: "strategy", title: "Strategy" },
    { slug: "generator", title: "How stages are made" },
    { slug: "controls", title: "Controls" },
    { slug: "faq", title: "FAQ" },
    { slug: "glossary", title: "Glossary" },
    { slug: "changelog", title: "Changelog" },
    { slug: "roadmap", title: "Roadmap" },
    { slug: "team", title: "Team" },
    { slug: "credits", title: "Credits" },
  ];

  // no data.js here so $ is redefined
  const $ = (id) => document.getElementById(id);
  const gameFrame = $("gameFrame");
  const pageFrame = $("pageFrame");
  const prev = $("prev");
  const next = $("next");
  const links = $("links");

  // [INFO] Nav bar

  links.innerHTML = PAGES.map(
    (page) =>
      `<a href="#${page.slug}" data-slug="${page.slug}">${page.title}</a>`,
  ).join("");
  prev.onclick = () => go(index() - 1);
  next.onclick = () => go(index() + 1);

  function currentSlug() {
    const slug = location.hash.slice(1);
    return PAGES.some((page) => page.slug === slug) ? slug : "play";
  }
  function index() {
    return PAGES.findIndex((page) => page.slug === currentSlug());
  }
  // setting the hash fires show()
  function go(i) {
    if (PAGES[i]) location.hash = PAGES[i].slug;
  }

  // [INFO] Showing a page

  function setOff(frame, off) {
    frame.classList.toggle("off", off);
    frame.inert = off; // so you can't tab into a hidden frame
  }

  // lets the game pause its music when hidden
  function tellGame() {
    const visible = !gameFrame.classList.contains("off");
    if (gameFrame.contentWindow) {
      gameFrame.contentWindow.postMessage({ zero: "view", visible }, "*");
    }
  }

  let pageSlug = null; // what pageFrame holds right now
  let pending = false; // pageFrame is mid-load

  function openPage(slug) {
    setOff(pageFrame, false);
    if (pageSlug === slug) return;
    pageSlug = slug;
    pending = true;
    pageFrame.classList.remove("ready");
    const url = new URL(`pages/${slug}.html`, root).href;
    try {
      // replace() so Back doesn't fill up with every page
      pageFrame.contentWindow.location.replace(url);
    } catch (error) {
      pageFrame.src = url; // replace() can throw, fall back
    }
  }

  function show() {
    const slug = currentSlug();
    const i = index();
    for (const a of links.children) {
      const here = a.dataset.slug === slug;
      a.classList.toggle("current", here);
      if (here) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    prev.disabled = i === 0;
    next.disabled = i === PAGES.length - 1;
    document.title = slug === "play" ? "ZERO" : `${PAGES[i].title} · ZERO`;
    links
      .querySelector(".current")
      .scrollIntoView({ inline: "center", block: "nearest" });

    if (slug === "play") {
      // game loads once, after that it's only hidden/shown
      if (!gameFrame.getAttribute("src")) gameFrame.src = "game.html";
      setOff(pageFrame, true);
      setOff(gameFrame, false);
    } else {
      setOff(gameFrame, true);
      openPage(slug);
    }
    tellGame();
  }

  gameFrame.addEventListener("load", () => {
    gameFrame.classList.add("ready");
    tellGame();
  });
  pageFrame.addEventListener("load", () => {
    if (!pending) return; // the blank page it starts with
    pending = false;
    pageFrame.classList.add("ready");
  });

  addEventListener("hashchange", show);

  // [INFO] Messages from pages

  addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data.zero !== "string") return; // not ours
    if (event.source === gameFrame.contentWindow && data.zero === "damage") {
      document.body.classList.toggle("damage-scene", !!data.on);
    }
    if (data.zero === "goto" && PAGES.some((page) => page.slug === data.slug)) {
      location.hash = data.slug;
    }
  });

  // [INFO] Background video

  const video = $("bgVideo");
  const reveal = () => video.classList.add("ready");
  video.addEventListener("playing", reveal, { once: true });
  setTimeout(reveal, 2000); // fallback so it never stays invisible
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) video.pause();

  show();
})();
