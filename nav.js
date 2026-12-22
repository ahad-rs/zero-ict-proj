// connects a page to the shell. loaded by game.html and everything in pages/

(() => {
  const root = new URL(".", document.currentScript.src);

  // [INFO] Page names

  // "play" for game.html, else the slug of pages/<slug>.html. null if it's not our site
  function slugOf(url) {
    if (url.protocol !== root.protocol || url.host !== root.host) return null;
    if (!url.pathname.startsWith(root.pathname)) return null;
    const rest = url.pathname.slice(root.pathname.length);
    if (rest === "" || rest === "index.html" || rest === "game.html") {
      return "play";
    }
    const match = rest.match(/^pages\/([\w-]+)\.html$/);
    return match ? match[1] : null;
  }

  const slug = slugOf(new URL(location.href)) || "play"; // unknown = play

  // [INFO] Opened on its own

  // not inside the shell, so bounce to index.html#<slug>
  if (window.top === window) {
    location.replace(new URL("index.html#" + slug, root));
    return;
  }

  document.documentElement.classList.add("framed"); // see-through bg
  if (slug !== "play") document.documentElement.classList.add("info"); // lets info pages scroll

  // [INFO] Links

  // internal links tell the shell to switch page, external ones open a new tab
  document.addEventListener("click", (event) => {
    const a = event.target.closest && event.target.closest("a[href]");
    if (!a || a.target === "_blank") return;
    const url = new URL(a.getAttribute("href"), location.href);
    const same = url.pathname === location.pathname && url.hash;
    if (same) return; // #anchor on this page, let the browser do it
    const target = slugOf(url);
    if (target) {
      event.preventDefault();
      parent.postMessage({ zero: "goto", slug: target }, "*");
    } else {
      a.target = "_blank";
      a.rel = "noopener";
    }
  });

  if (slug !== "play") return; // rest is game page only

  // [INFO] Game page only

  // shell hides the game on other pages, so pause music (and bring it back after)
  addEventListener("message", (event) => {
    const data = event.data;
    if (event.source !== parent || !data || data.zero !== "view") return; // only trust the shell
    if (typeof gameMusic === "undefined") return; // motion.js hasn't loaded yet
    if (!data.visible) gameMusic.pause();
    else if (musicWanted && !musicMuted) gameMusic.play().catch(() => {}); // autoplay block, ignore
  });

  // [INFO] Damage scene

  // nav bar lives in the shell, so tell it when damage-scene toggles on <body>
  function watchDamage() {
    let last = false;
    new MutationObserver(() => {
      const on = document.body.classList.contains("damage-scene");
      if (on === last) return; // some other class changed
      last = on;
      parent.postMessage({ zero: "damage", on }, "*");
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }
  // body might not exist yet
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchDamage);
  } else {
    watchDamage();
  }
})();
