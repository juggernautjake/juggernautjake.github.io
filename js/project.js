/* Dedicated project page. Reads ?id= and renders from PROJECTS (js/projects.js).
   New rich content lives in p.detail; falls back to the card fields when absent. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---- skin switcher (shared behaviour) ---- */
  const root = document.documentElement;
  function applySkin(skin) {
    if (!skin || skin === "professional") root.removeAttribute("data-skin");
    else root.setAttribute("data-skin", skin);
    localStorage.setItem("jm-skin", skin || "professional");
    const sel = $("#skin"); if (sel) sel.value = skin || "professional";
  }
  applySkin(localStorage.getItem("jm-skin") || "professional");

  const id = new URLSearchParams(location.search).get("id");
  const p = (typeof PROJECTS !== "undefined" ? PROJECTS : []).find((x) => x.id === id);
  const host = $("#project");

  if (!p) {
    host.innerHTML = `<div class="proj-hero"><h1>Project not found</h1>
      <p class="lede">That project id isn't on the list. <a href="index.html#work">Back to all projects →</a></p></div>`;
    wireChrome();
    return;
  }

  document.title = p.title + " — Jacob Maddux";
  const d = p.detail || {};

  /* ---- media gallery ---- */
  function mediaHtml() {
    const items = d.media || [];
    if (!items.length) {
      return `<p class="media-empty">A screenshot &amp; video tour of ${esc(p.title)} is being captured — check back shortly, or ask me for a live walkthrough.</p>`;
    }
    return `<div class="gallery">${items.map((m) => {
      const wide = m.wide ? " wide" : "";
      if (m.type === "video") {
        const poster = m.poster ? ` poster="${esc(m.poster)}"` : "";
        return `<figure class="shot${wide}"><video controls preload="metadata"${poster} ${m.src2 ? "" : ""}>
          <source src="${esc(m.src)}" type="video/mp4">${m.srcWebm ? `<source src="${esc(m.srcWebm)}" type="video/webm">` : ""}</video>
          ${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ""}</figure>`;
      }
      return `<figure class="shot${wide}"><img src="${esc(m.src)}" alt="${esc(m.caption || p.title)}" loading="lazy" data-zoom="${esc(m.src)}">
        ${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ""}</figure>`;
    }).join("")}</div>`;
  }

  /* ---- built / future / timeline ---- */
  const builtHtml = (d.built && d.built.length)
    ? `<section class="reveal"><h2>What's built today</h2><ul class="ul-check">${d.built.map((b) => `<li>${esc(b)}</li>`).join("")}</ul></section>` : "";

  const futureHtml = (d.future && d.future.length)
    ? `<section class="reveal"><h2>The road ahead${d.v1 && d.v1.date ? ` — v1 projected ${esc(d.v1.date)}` : ""}</h2>
        <div class="road">${d.future.map((f) => `<div class="phase"><div class="when">${esc(f.when)}</div>
          <ul>${f.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</div>
        ${d.v1 && d.v1.needs ? `<p class="note"><b>To reach v1 (usable by others):</b> ${esc(d.v1.needs)}</p>` : ""}</section>` : "";

  function timelineHtml() {
    const broad = d.timelineBroad || [];
    const detail = d.timelineDetailed || [];
    if (!broad.length && !detail.length) return "";
    const rows = [];
    broad.forEach((e) => rows.push(`<div class="ev"><div class="when">${esc(e.when)}</div><div class="what">${esc(e.what)}</div></div>`));
    detail.forEach((e) => rows.push(`<div class="ev detail"><div class="when">${esc(e.when)}</div><div class="what">${esc(e.what)}</div></div>`));
    return `<section class="reveal"><h2>Milestones so far</h2>
      <div class="timeline" id="tl">${rows.join("")}</div>
      ${detail.length ? `<button class="tl-toggle" id="tlToggle">Show detailed timeline ↓</button>` : ""}</section>`;
  }

  /* ---- sidebar: run / download ---- */
  function runPanel() {
    const run = d.run || {};
    const steps = (run.steps && run.steps.length) ? run.steps : (p.tryIt || []);
    const btns = [];
    if (p.links && p.links.download) btns.push(`<a class="btn btn-primary" href="${esc(p.links.download)}" target="_blank" rel="noopener">Download ↗</a>`);
    if (p.links && p.links.demo) btns.push(`<a class="btn ${p.links.download ? "btn-ghost" : "btn-primary"}" href="${esc(p.links.demo)}" target="_blank" rel="noopener">Open live demo ↗</a>`);
    const reqs = [];
    if (run.platforms) reqs.push(`<div class="req"><b>Platforms</b><span>${esc(run.platforms.join(", "))}</span></div>`);
    (run.requirements || []).forEach((r) => reqs.push(`<div class="req"><b>Needs</b><span>${esc(r)}</span></div>`));
    if (!btns.length && !steps.length && !reqs.length) return "";
    return `<div class="panel reveal"><h3>${(p.links && (p.links.download || p.links.demo)) ? "Download &amp; run" : "How to try it"}</h3>
      ${btns.join("")}
      ${reqs.join("")}
      ${steps.length ? `<ol class="steps" style="margin-top:14px">${steps.map((s) => `<li>${s}</li>`).join("")}</ol>` : ""}</div>`;
  }

  function linksPanel() {
    const out = [];
    if (p.links && p.links.repo) out.push(`<a href="${esc(p.links.repo)}" target="_blank" rel="noopener">Source code on GitHub ↗</a>`);
    if (p.links && p.links.video) out.push(`<a href="${esc(p.links.video)}" target="_blank" rel="noopener">Watch a demo ↗</a>`);
    if (p.links && p.links.privateNote) out.push(`<span class="tag">${esc(p.links.privateNote)}</span>`);
    if (!out.length) return "";
    return `<div class="panel reveal"><h3>Links</h3><div class="meta-links">${out.join("")}</div></div>`;
  }

  const metricsPanel = (p.metrics && p.metrics.length)
    ? `<div class="panel reveal"><h3>At a glance</h3>${p.metrics.map((m) => `<div class="req"><b style="min-width:62px;color:var(--accent);font-family:var(--display);font-size:16px">${esc(m.n)}</b><span>${esc(m.l)}</span></div>`).join("")}</div>` : "";

  const stackPanel = (p.stack && p.stack.length)
    ? `<div class="panel reveal"><h3>Built with</h3><div class="chips" style="margin-top:0">${p.stack.map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div></div>` : "";

  const quoteHtml = p.quote
    ? `<figure class="quote reveal"><blockquote>${esc(p.quote.text)}</blockquote><figcaption>— ${esc(p.quote.who)}</figcaption></figure>` : "";

  const v1 = d.v1 || {};
  const v1badge = v1.status === "Live" || v1.status === "live"
    ? `<span class="v1badge live">● Live &amp; in use</span>`
    : (v1.date ? `<span class="v1badge">v1 projected · ${esc(v1.date)}</span>` : "");

  const overview = d.overview || p.blurb;

  host.innerHTML = `
    <div class="proj-hero">
      <div class="cat">${esc(p.category)} · ${esc(p.tier || "")}</div>
      <h1>${esc(p.title)}</h1>
      <p class="lede">${esc(d.purpose || p.blurb)}</p>
      ${v1badge}
    </div>
    <div class="proj-layout">
      <div class="proj-main">
        <section class="reveal">${mediaHtml()}</section>
        <section class="reveal"><h2>What it is</h2><div class="prose"><p>${esc(overview)}</p>${p.note ? `<p>${esc(p.note)}</p>` : ""}</div>${quoteHtml}</section>
        ${builtHtml}
        ${futureHtml}
        ${timelineHtml()}
      </div>
      <aside class="aside">
        ${runPanel()}
        ${linksPanel()}
        ${metricsPanel}
        ${stackPanel}
      </aside>
    </div>`;

  /* ---- interactions ---- */
  function wireChrome() {
    const sel = $("#skin");
    if (sel) { sel.value = localStorage.getItem("jm-skin") || "professional"; sel.addEventListener("change", () => applySkin(sel.value)); }
  }
  wireChrome();

  // timeline detail toggle
  const tlToggle = $("#tlToggle");
  if (tlToggle) tlToggle.addEventListener("click", () => {
    const tl = $("#tl"); const on = tl.classList.toggle("show-detail");
    tlToggle.textContent = on ? "Hide detailed timeline ↑" : "Show detailed timeline ↓";
  });

  // lightbox
  const lb = $("#lightbox"), lbImg = $("#lightbox-img");
  host.addEventListener("click", (e) => {
    const z = e.target.closest("[data-zoom]");
    if (z) { lbImg.src = z.getAttribute("data-zoom"); lb.classList.add("open"); }
  });
  function closeLb() { lb.classList.remove("open"); lbImg.src = ""; }
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.closest(".x")) closeLb(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLb(); });

  // reveal
  const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: 0.1 });
  $$(".reveal").forEach((el) => io.observe(el));
  setTimeout(() => $$(".reveal:not(.in)").forEach((el) => el.classList.add("in")), 1500);
})();
