/* Portfolio behavior: render projects, filter, detail modal, theme, reveal, counters. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---- theme ---- */
  const root = document.documentElement;
  const saved = localStorage.getItem("jm-theme");
  if (saved) root.setAttribute("data-theme", saved);
  else if (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches) root.setAttribute("data-theme", "dark");
  function toggleTheme() {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("jm-theme", next);
    renderThemeIcon();
  }
  function renderThemeIcon() {
    const b = $("#theme"); if (b) b.textContent = root.getAttribute("data-theme") === "dark" ? "☀" : "☾";
  }

  /* ---- chips/links helpers ---- */
  const chips = (arr) => `<div class="chips">${arr.map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div>`;
  function linkRow(p) {
    const out = [];
    if (p.links.repo) out.push(`<a href="${esc(p.links.repo)}" target="_blank" rel="noopener">Code ↗</a>`);
    if (p.links.demo) out.push(`<a href="${esc(p.links.demo)}" target="_blank" rel="noopener">Live demo ↗</a>`);
    if (p.links.download) out.push(`<a href="${esc(p.links.download)}" target="_blank" rel="noopener">Download ↗</a>`);
    if (p.links.video) out.push(`<a href="${esc(p.links.video)}" target="_blank" rel="noopener">Watch demo ↗</a>`);
    if (p.links.privateNote) out.push(`<span class="tag">${esc(p.links.privateNote)}</span>`);
    return out.length ? `<div class="links">${out.join("")}</div>` : "";
  }
  const quoteBlock = (p) => p.quote
    ? `<figure class="quote"><blockquote>${esc(p.quote.text)}</blockquote><figcaption>&mdash; ${esc(p.quote.who)}</figcaption></figure>`
    : "";

  /* ---- featured ---- */
  function renderFeatured() {
    const host = $("#featured"); if (!host) return;
    host.innerHTML = PROJECTS.filter((p) => p.featured).map((p) => `
      <article class="feat reveal" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.title)} details">
        <div class="body">
          <div class="cat">${esc(p.category)}</div>
          <h3>${esc(p.title)}</h3>
          <p class="desc">${esc(p.blurb)}</p>
          ${chips(p.stack)}
          ${linkRow(p)}
          ${quoteBlock(p)}
        </div>
        <div class="side">
          ${(p.metrics || []).map((m) => `<div class="metric"><b>${esc(m.n)}</b><span>${esc(m.l)}</span></div>`).join("")}
          <div class="links" style="margin-top:6px"><button class="linklike" data-open="${esc(p.id)}">How to try it →</button></div>
        </div>
      </article>`).join("");
  }

  /* ---- grid + filters ---- */
  const CATS = ["All", "Business platform", "AI & cloud", "Learning", "Game", "App", "Hardware", "Utility"];
  let activeCat = "All";
  function renderFilters() {
    const host = $("#filters"); if (!host) return;
    host.innerHTML = CATS.map((c) => `<button class="pill${c === activeCat ? " active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  }
  function renderGrid() {
    const host = $("#grid"); if (!host) return;
    const list = PROJECTS.filter((p) => activeCat === "All" || p.category === activeCat);
    host.innerHTML = list.map((p) => `
      <article class="card reveal in" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.title)} details">
        <div class="cat">${esc(p.category)}</div>
        <h3>${esc(p.title)}</h3>
        <p class="desc">${esc(p.blurb)}</p>
        <div class="tier ${p.tier === "Flagship" ? "flagship" : ""}">${esc(p.tier || "")}</div>
      </article>`).join("");
  }

  /* ---- modal ---- */
  function openModal(id) {
    const p = PROJECTS.find((x) => x.id === id); if (!p) return;
    const steps = (p.tryIt || []).map((s) => `<li>${s}</li>`).join("");
    $("#modal").innerHTML = `
      <button class="close" aria-label="Close" data-close>×</button>
      <div class="cat">${esc(p.category)} · ${esc(p.tier || "")}</div>
      <h3>${esc(p.title)}</h3>
      <p class="desc">${esc(p.blurb)}</p>
      ${chips(p.stack)}
      ${linkRow(p)}
      ${quoteBlock(p)}
      ${steps ? `<h4>How to try it</h4><ul class="steps">${steps}</ul>` : ""}
      ${p.note ? `<div class="note">${p.note}</div>` : ""}`;
    const back = $("#modalBack");
    back.classList.add("open"); back.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    const back = $("#modalBack");
    back.classList.remove("open"); back.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  /* ---- reveal + counters ---- */
  function observeReveal() {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));
    // safety: never leave content hidden if the observer doesn't fire
    setTimeout(() => $$(".reveal:not(.in)").forEach((el) => el.classList.add("in")), 1600);
  }
  function countUp() {
    $$("[data-count]").forEach((el) => {
      const target = parseFloat(el.dataset.count), suffix = el.dataset.suffix || "";
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = target.toLocaleString() + suffix; return; }
      let start = null; const dur = 1400;
      const step = (t) => { if (!start) start = t; const k = Math.min(1, (t - start) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString() + suffix;
        if (k < 1) requestAnimationFrame(step); };
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { requestAnimationFrame(step); io.disconnect(); } }), { threshold: 0.4 });
      io.observe(el);
    });
  }

  /* ---- events ---- */
  function wire() {
    document.addEventListener("click", (e) => {
      const t = e.target;
      if (t.closest("#theme")) return toggleTheme();
      const cat = t.closest("[data-cat]"); if (cat) { activeCat = cat.dataset.cat; renderFilters(); renderGrid(); return; }
      const open = t.closest("[data-open]"); if (open) { e.stopPropagation(); return openModal(open.dataset.open); }
      if (t.closest("[data-close]") || t.id === "modalBack") return closeModal();
      const card = t.closest(".card[data-id], .feat[data-id]"); if (card && !t.closest("a")) return openModal(card.dataset.id);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
      if (e.key === "Enter") { const c = document.activeElement; if (c && c.dataset && c.dataset.id) openModal(c.dataset.id); }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderThemeIcon(); renderFeatured(); renderFilters(); renderGrid(); wire(); observeReveal(); countUp();
  });
})();
