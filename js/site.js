/* Portfolio home: render projects (cards link to project.html?id=), filter, skin switcher, reveal, counters. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const href = (id) => `project.html?id=${encodeURIComponent(id)}`;

  /* ---- skin switcher ---- */
  const root = document.documentElement;
  function applySkin(skin) {
    if (!skin || skin === "professional") root.removeAttribute("data-skin");
    else root.setAttribute("data-skin", skin);
    localStorage.setItem("jm-skin", skin || "professional");
    const sel = $("#skin"); if (sel) sel.value = skin || "professional";
  }
  applySkin(localStorage.getItem("jm-skin") || "professional");

  /* ---- helpers ---- */
  const chips = (arr) => `<div class="chips">${(arr || []).map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div>`;
  const quoteBlock = (p) => p.quote
    ? `<figure class="quote"><blockquote>${esc(p.quote.text)}</blockquote><figcaption>&mdash; ${esc(p.quote.who)}</figcaption></figure>`
    : "";

  /* ---- featured ---- */
  function renderFeatured() {
    const host = $("#featured"); if (!host) return;
    host.innerHTML = PROJECTS.filter((p) => p.featured).map((p) => `
      <a class="feat reveal" href="${href(p.id)}" aria-label="${esc(p.title)} — open project">
        <div class="body">
          <div class="cat">${esc(p.category)}</div>
          <h3>${esc(p.title)}</h3>
          <p class="desc">${esc(p.blurb)}</p>
          ${chips(p.stack)}
          ${quoteBlock(p)}
        </div>
        <div class="side">
          ${(p.metrics || []).map((m) => `<div class="metric"><b>${esc(m.n)}</b><span>${esc(m.l)}</span></div>`).join("")}
          <div class="more">View project, media &amp; roadmap →</div>
        </div>
      </a>`).join("");
  }

  /* ---- grid + filters ---- */
  const CATS = ["All", "Business platform", "Client site", "AI & cloud", "Learning", "Game", "App", "Hardware", "Utility"];
  let activeCat = "All";
  function renderFilters() {
    const host = $("#filters"); if (!host) return;
    host.innerHTML = CATS.map((c) => `<button class="pill${c === activeCat ? " active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  }
  function renderGrid() {
    const host = $("#grid"); if (!host) return;
    const list = PROJECTS.filter((p) => activeCat === "All" || p.category === activeCat);
    host.innerHTML = list.map((p) => `
      <a class="card reveal in" href="${href(p.id)}" aria-label="${esc(p.title)} — open project">
        <div class="cat">${esc(p.category)}</div>
        <h3>${esc(p.title)}</h3>
        <p class="desc">${esc(p.blurb)}</p>
        <div class="foot"><span class="tier ${p.tier === "Flagship" ? "flagship" : ""}">${esc(p.tier || "")}</span><span class="go">View →</span></div>
      </a>`).join("");
  }

  /* ---- reveal + counters ---- */
  function observeReveal() {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((el) => io.observe(el));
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
    const sel = $("#skin");
    if (sel) { sel.value = localStorage.getItem("jm-skin") || "professional"; sel.addEventListener("change", () => applySkin(sel.value)); }
    const filters = $("#filters");
    if (filters) filters.addEventListener("click", (e) => {
      const cat = e.target.closest("[data-cat]"); if (!cat) return;
      activeCat = cat.dataset.cat; renderFilters(); renderGrid(); observeReveal();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderFeatured(); renderFilters(); renderGrid(); wire(); observeReveal(); countUp();
  });
})();
