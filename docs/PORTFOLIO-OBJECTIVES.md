# Portfolio & Projects — Actionable Objectives

Goal: every project listed, up to date, each with its own detailed project page; every repo
fleshed out and public-ready; résumé fully geared to a **full-stack developer** role.
Working rule: complete one objective, check it off, move to the next. Judgment calls made
without stopping to ask. Live site goes public in **one final publish** at the end.

Status legend: [ ] todo · [~] in progress · [x] done

---

## Phase 0 — Foundation (site architecture + look)  ✅ DONE (staged on branch portfolio/pages-rebuild)
- [x] **O1. Professional restyle + theme switcher.** Rebuild `css/site.css` around the
  original `my-portfolio` palette: **professional base** (white/near-white bg, black ink,
  Inter/Arial, subtle `#dee2e6` rules) as default, plus a working **theme switcher**
  (Homestar-Runner-style skin picker that still displays everything cleanly): professional,
  sci-fi/space, high-fantasy, western, cyberpunk, gym. Signature card hover (translateY,
  shadow). Fix spacing/placement issues from the parchment build.
- [x] **O2. Dedicated per-project pages.** New `project.html` + `js/project.js`. Clicking a
  project opens `project.html?id=<id>` (replacing the modal) with: overview, what's built,
  media gallery (images/gif/video), **timeline** (broad default + "show detailed" toggle),
  **v1 roadmap** with projected "usable by others" dates, and **download/run instructions +
  requirements** where applicable (judgment per project).
- [x] **O3. Extend the project schema.** Grow `js/projects.js` entries to carry:
  `overview`, `built[]`, `roadmap[] {when, items[]}`, `v1 {date, needs[]}`,
  `timelineBroad[]`, `timelineDetailed[]`, `media[] {type, src, poster, caption}`,
  `run {platforms, requirements[], steps[], downloadUrl}`.

## Phase 1 — Content for every project
- [x] **O4. Write full content** (first pass done for all 18 — purpose/built/roadmap/v1/timeline/run) (overview / built / roadmap / v1 date /
  timeline / run) — flagships first: Starr, TNT MKR, Dayspring, Lantern, Multiplayer Game,
  4X, prism; then grid: margins, bible, rgb, shire, neon, pip, ttrpg, dndvoice, social, spotify.
- [~] **O5. Capture media** — DONE: Lantern (4 shots), Neon, Pip. TODO: Dayspring, Shire preview, games (gifs), client sites, Starr/TNT tours: web/app projects → screenshots (+ short gif of a flow);
  games → gif/short video of gameplay. Use live demos where they exist (Lantern, Neon, Pip);
  attempt local Unity (4X, Pip-Steam) / Godot (Multiplayer) builds for capture. Lantern
  screenshots already captured in `assets/shots/lantern/`.

## Phase 2 — Client websites section
- [~] **O6. Client work section.** DONE: CTIC added (live, screenshot, "Client site" filter). Ash Acres EXCLUDED (it's a marketing pitch target, not Jacob's build). Centex: `centexair.com` live but unconfirmed as his — pending exact URL from Jacob. — Central Texas Insulators (texasinsulators.com, LIVE),
  Ash Acres Dairy, Starr Surveying (starr-surveying.com). **Vista Iowa stays a private card**
  (confidential, no public link). **Centex A/C** — pull URL from email, add if live+public.
  **A to Z Tree Service — excluded (site down).**

## Phase 3 — Fixes
- [ ] **O7. Lantern demo video stutter.** Each "video" is Opus narration + a JSON animation
  timeline rendered in-browser; stutter is playback-side, not encoding. Diagnose the player
  (`lantern-demo`), fix the jank, commit to demo + `astr-901` source.
- [~] **O8. Stale cards.** prism card fixed (repo now linked). Remaining: sweep all cards' links/claims.
  Sweep every card's links/claims for accuracy.

## Phase 4 — Repo hygiene (every repo public-ready)
- [~] **O9. Licenses + docs.** DONE: pushed 11 LICENSE files (proprietary on STARR-SURVEYING, multiplayer-game, juggernautjake.github.io; MIT on Shopping-Cart, FETCH_DATA_EXERCISE, BattleWorld, BallExtraCredit, Holy-Grail-Project, Bad-Bank-Application, PacMan, dndProject) + 5 READMEs (the bare bootcamp repos). prism/dayspring/lantern/Tic-Tac-Toe/deploy already licensed — left as-is. 4XSpaceStrategy skipped (GitHub marks it a FORK — flag to Jacob). TODO: pin best repos (profile UI), `.gitignore` where missing. — Original: Add LICENSE to all 18 public repos — **proprietary/all-rights-
  reserved** on flagships (Starr, Dayspring, Lantern, prism, Multiplayer Game, 4X, portfolio);
  **MIT** on bootcamp exercises. READMEs for the 5 bare repos (Shopping-Cart, BattleWorld,
  BallExtraCredit, Holy-Grail-Project, Bad-Bank-Application). `.gitignore` where missing.
  Clear repo **descriptions + topics**; pin the best 6 on the GitHub profile.
- [ ] **O10. bible-app token.** `my-data/eco-token.txt` committed in a PRIVATE repo — Jacob
  rotates it, then strip from history. (Owner action flagged.)

## Phase 5 — Résumé (full-stack focus)
- [x] **O11. Résumé rebuild.** DONE. Reframed `resume.html` (portfolio, committed 3547a83 on
  branch) + synced the sendable `10-career/resumes/2026-12-jacob-maddux-resume.html` and
  regenerated its PDF. Title → "Lead Software Developer" (dropped "& Party Chief"); removed the
  Survey Field Crew job, the 2013–2021 non-technical "earlier work" line, the Trimble/ALTA
  surveying skills block, and SUR 292 (surveying law). Kept Starr as software/automation work.
  **Certs:** Jacob confirmed NONE earned yet — added an honest "In progress (2026)" line only
  (Microsoft Azure Fundamentals · IBM SkillsBuild AI · Google Prompt Engineering — the tracks
  he's actually studying). Did NOT fabricate earned credentials. Mirror-de-emphasis of Credly
  work history still needs Jacob signed in (owner action, deferred).

## Phase 6 — Publish
- [x] **O12. One go-live. DONE 2026-12-25.** Jacob confirmed Rich already knows (named Vista
  testimonial cleared) and to keep phone+email on the résumé. Merged main's LICENSE into the
  branch (merge-base ae1f077; only LICENSE differed), then fast-forwarded `main` to the rebuild
  (`0ade163`) and pushed. GitHub Pages rebuilt and the new multi-page professional site is LIVE
  at https://juggernautjake.github.io/ (verified: light professional theme serving correctly;
  the dark look seen first was a browser-cached old site.css, not the server). Branch backed up
  to origin as `portfolio/pages-rebuild`. Net change to live: +10 files, 5 modified, 0 lost.
