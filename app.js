/* ============================================================================
   BUILDING FOREVER — COMPLETE 9-MODULE INTERACTIVE COURSE RUNTIME
   Zero backend · Private localStorage with verified writes · Both tracks
   ============================================================================ */

(function () {
  "use strict";

  const COURSE = window.BF_COURSE_DATA;
  if (!COURSE || !Array.isArray(COURSE.modules)) {
    console.error("BF_COURSE_DATA missing");
    return;
  }

  const MODULES = COURSE.modules;
  const TOTAL_MODS = MODULES.length; // 9
  const TOTAL_SCREENS = 5;

  const STORAGE = {
    track: "bf_full_v1_track",
    screen: "bf_full_v1_screen",
    readMod: "bf_full_v1_mod",
    section: "bf_full_v1_section",
    reflectPrefix: "bf_full_v1_reflect_",
    gutBeforePrefix: "bf_full_v1_gut_before_",
    gutAfterPrefix: "bf_full_v1_gut_after_",
    completedPrefix: "bf_full_v1_completed_",
    flagsPrefix: "bf_full_v1_flags_",
  };

  // --------------------------------------------------------------------------
  // SAFE STORAGE HELPERS (TRUTHFUL VERIFICATION)
  // --------------------------------------------------------------------------
  function safeRead(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeWrite(key, val) {
    try {
      const str = String(val);
      window.localStorage.setItem(key, str);
      return window.localStorage.getItem(key) === str;
    } catch (_) {
      return false;
    }
  }

  function readJson(key, fallback) {
    const raw = safeRead(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInline(str) {
    // Allow simple **bold** and *italic* safely after escaping HTML
    return escapeHtml(str)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  // --------------------------------------------------------------------------
  // STATE
  // --------------------------------------------------------------------------
  const rawSavedMod = Number(safeRead(STORAGE.readMod));
  const initialMod = rawSavedMod >= 1 && rawSavedMod <= TOTAL_MODS ? rawSavedMod : 1;

  const state = {
    screen: 1,
    track: safeRead(STORAGE.track) === "women" ? "women" : "men",
    filter: "all",
    readMod: initialMod,
    lastSection: safeRead(STORAGE.section) === "reflection" ? "reflection" : "top",
    kineticVal: 0,
    coverPaused: false,
    // Per-view interactive state (reset cleanly when switching modules)
    dilemmaPick: null,
    dilemmaTwistOpen: false,
    letterOpen: { "0": false, "1": false },
    letterTwistOpen: false,
  };

  function getCompletedSet(track = state.track) {
    const arr = readJson(`${STORAGE.completedPrefix}${track}`, []);
    return new Set(Array.isArray(arr) ? arr.map(Number).filter((n) => n >= 1 && n <= TOTAL_MODS) : []);
  }

  function markModuleComplete(modNum) {
    const set = getCompletedSet();
    set.add(Number(modNum));
    safeWrite(`${STORAGE.completedPrefix}${state.track}`, JSON.stringify(Array.from(set).sort((a, b) => a - b)));
    updateProgressUI();
  }

  function getFlagsMap() {
    const obj = readJson(`${STORAGE.flagsPrefix}${state.track}`, {});
    return obj && typeof obj === "object" ? obj : {};
  }

  function saveFlagPick(itemId, pick) {
    const map = getFlagsMap();
    map[itemId] = pick;
    safeWrite(`${STORAGE.flagsPrefix}${state.track}`, JSON.stringify(map));
  }

  // --------------------------------------------------------------------------
  // PROGRESS & RESUME UI
  // --------------------------------------------------------------------------
  function updateProgressUI() {
    const done = getCompletedSet();
    const count = done.size;
    const pct = Math.round((count / TOTAL_MODS) * 100);

    const pText = document.getElementById("placardProgressText");
    const pPct = document.getElementById("placardProgressPct");
    const pFill = document.getElementById("placardProgressFill");
    if (pText) pText.textContent = `${count} / ${TOTAL_MODS} CHAPTERS`;
    if (pPct) pPct.textContent = `${pct}%`;
    if (pFill) pFill.style.width = `${pct}%`;

    const cpsLabel = document.getElementById("cpsLabel");
    const cpsFill = document.getElementById("cpsFill");
    if (cpsLabel) cpsLabel.textContent = `${count} / ${TOTAL_MODS} CHAPTERS · ~6–8 MIN EACH`;
    if (cpsFill) cpsFill.style.width = `${pct}%`;

    const mapBadge = document.getElementById("mapCompleteBadge");
    if (mapBadge) mapBadge.textContent = `${count} / ${TOTAL_MODS} DONE`;

    // Home resume banner
    const resumeBanner = document.getElementById("homeResumeBanner");
    const resumeLabel = document.getElementById("homeResumeLabel");
    const hasAnyProgress = count > 0 || Boolean(safeRead(`${STORAGE.reflectPrefix}${state.readMod}_${state.track}`)) || state.readMod > 1;
    if (resumeBanner && resumeLabel) {
      resumeBanner.hidden = !hasAnyProgress;
      const modObj = MODULES[state.readMod - 1] || MODULES[0];
      const trackTxt = state.track === "women" ? "Young Woman Track" : "Young Man Track";
      resumeLabel.textContent = `Mod. 0${modObj.num}: ${modObj.short} · ${trackTxt}`;
    }
  }

  // --------------------------------------------------------------------------
  // NAVIGATION (SCREENS 01 / 05)
  // --------------------------------------------------------------------------
  function goToScreen(n, updateHash = true, scrollTop = true) {
    const num = Math.max(1, Math.min(TOTAL_SCREENS, Number(n) || 1));
    state.screen = num;
    safeWrite(STORAGE.screen, String(num));

    document.querySelectorAll(".screen").forEach((el) => {
      el.classList.toggle("is-active", Number(el.dataset.screen) === num);
    });

    document.querySelectorAll(".step-seg").forEach((btn) => {
      const active = Number(btn.dataset.goto) === num;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    document.querySelectorAll(".placard-nav-btn").forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.goto) === num);
    });

    const topCounter = document.getElementById("topCounter");
    if (topCounter) topCounter.textContent = `0${num} / 0${TOTAL_SCREENS}`;

    const prevBtn = document.getElementById("prevScreenBtn");
    const nextBtn = document.getElementById("nextScreenBtn");
    if (prevBtn) prevBtn.disabled = num === 1;
    if (nextBtn) nextBtn.disabled = num === TOTAL_SCREENS;

    if (num === 3) renderModules();
    if (num === 4) renderReader();
    if (num === 5) renderCompass();

    if (updateHash && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", `#s${num}`);
    }

    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function openModule(modNum, section = "top") {
    const num = Math.max(1, Math.min(TOTAL_MODS, Number(modNum) || 1));
    state.readMod = num;
    state.lastSection = section === "reflection" ? "reflection" : "top";
    state.dilemmaPick = null;
    state.dilemmaTwistOpen = false;
    state.letterOpen = { "0": false, "1": false };
    state.letterTwistOpen = false;

    safeWrite(STORAGE.readMod, String(num));
    safeWrite(STORAGE.section, state.lastSection);
    safeWrite(STORAGE.track, state.track);

    goToScreen(4, true, state.lastSection !== "reflection");

    if (state.lastSection === "reflection") {
      requestAnimationFrame(() => {
        const rBox = document.getElementById("rReflectionBox");
        if (rBox) rBox.scrollIntoView({ behavior: "instant", block: "center" });
      });
    }
  }

  // --------------------------------------------------------------------------
  // TRACK SWITCHING
  // --------------------------------------------------------------------------
  function setTrack(track) {
    const next = track === "women" ? "women" : "men";
    state.track = next;
    safeWrite(STORAGE.track, next);

    const mastLabel = document.getElementById("mastheadTrackLabel");
    if (mastLabel) mastLabel.textContent = next === "women" ? "WOMEN" : "MEN";

    document.querySelectorAll(".track-card").forEach((card) => {
      const selected = card.dataset.trackPick === next;
      card.classList.toggle("is-selected", selected);
      card.setAttribute("aria-checked", selected ? "true" : "false");
    });

    document.querySelectorAll(".placard-track-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.trackPick === next);
    });

    updateProgressUI();
    if (state.screen === 3) renderModules();
    if (state.screen === 4) renderReader();
    if (state.screen === 5) renderCompass();
  }

  // --------------------------------------------------------------------------
  // SCREEN 02 — KINETIC CONCEPT SLIDER
  // --------------------------------------------------------------------------
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hexA, hexB, t) {
    const a = [parseInt(hexA.slice(1, 3), 16), parseInt(hexA.slice(3, 5), 16), parseInt(hexA.slice(5, 7), 16)];
    const b = [parseInt(hexB.slice(1, 3), 16), parseInt(hexB.slice(3, 5), 16), parseInt(hexB.slice(5, 7), 16)];
    return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
  }

  function updateKinetic(rawVal) {
    const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
    state.kineticVal = val;
    const t = val / 100;

    const slider = document.getElementById("kineticSlider");
    if (slider && Number(slider.value) !== val) slider.value = String(val);

    const bgColor = t < 0.5
      ? lerpColor("#1E5B69", "#DCECEB", t * 2)
      : lerpColor("#DCECEB", "#F8F6F0", (t - 0.5) * 2);

    const kBgRect = document.getElementById("kBgRect");
    const kStage = document.getElementById("kineticStage");
    if (kBgRect) kBgRect.setAttribute("fill", bgColor);
    if (kStage) kStage.style.backgroundColor = bgColor;

    const shift = lerp(0, 74, t);
    const figL = document.getElementById("kFigLeft");
    const figR = document.getElementById("kFigRight");
    if (figL) figL.setAttribute("transform", `translate(${shift.toFixed(1)}, 0)`);
    if (figR) figR.setAttribute("transform", `translate(${(-shift).toFixed(1)}, 0)`);

    const shL = document.getElementById("kShadowLeft");
    const shR = document.getElementById("kShadowRight");
    if (shL) {
      const x1 = 50 + shift;
      const x2 = 78 + shift;
      const b1 = lerp(-12, 178, t);
      const b2 = lerp(-48, 134, t);
      shL.setAttribute("points", `${x1.toFixed(1)},172 ${x2.toFixed(1)},172 ${b1.toFixed(1)},246 ${b2.toFixed(1)},246`);
    }
    if (shR) {
      const x1 = 282 - shift;
      const x2 = 310 - shift;
      const b1 = lerp(408, 226, t);
      const b2 = lerp(372, 182, t);
      shR.setAttribute("points", `${x1.toFixed(1)},172 ${x2.toFixed(1)},172 ${b1.toFixed(1)},246 ${b2.toFixed(1)},246`);
    }

    const link = document.getElementById("kLinkLine");
    if (link) {
      link.setAttribute("x1", (88 + shift).toFixed(1));
      link.setAttribute("x2", (272 - shift).toFixed(1));
      link.setAttribute("stroke-dasharray", t > 0.72 ? "0" : `${lerp(8, 2, t).toFixed(1)} ${lerp(7, 2, t).toFixed(1)}`);
      link.setAttribute("stroke-width", lerp(1.6, 2.8, t).toFixed(1));
    }

    const sparks = document.getElementById("kSparksGroup");
    const arch = document.getElementById("kArchGroup");
    if (sparks) sparks.setAttribute("opacity", Math.max(0, 1 - t * 1.65).toFixed(2));
    if (arch) arch.setAttribute("opacity", Math.max(0, (t - 0.25) / 0.75).toFixed(2));

    const pctEl = document.getElementById("kineticPercent");
    if (pctEl) pctEl.textContent = `${val}%`;

    const modeEl = document.getElementById("kModeLabel");
    const capEl = document.getElementById("kCaptionText");
    if (modeEl && capEl) {
      if (val < 33) {
        modeEl.textContent = "00 · HOLLYWOOD FIREWORKS";
        capEl.textContent = "Movies treat marriage like lightning: it hits you, you fall, and the credits roll right before real life starts.";
      } else if (val < 72) {
        modeEl.textContent = "01 · CLEARING THE NOISE";
        capEl.textContent = "There’s an older way to see it: not waiting for a feeling to hit, but looking at who you can actually build with.";
      } else {
        modeEl.textContent = "02 · CHOOSING A TEAMMATE";
        capEl.textContent = "Ezer kenegdo: not behind you, not in front — across from you, close enough to see your face.";
      }
    }

    const pFire = document.getElementById("presetFireworks");
    const pTeam = document.getElementById("presetTeammate");
    if (pFire) pFire.classList.toggle("is-active", val < 50);
    if (pTeam) pTeam.classList.toggle("is-active", val >= 50);
  }

  let kineticAnimFrame = null;
  function animateKineticTo(target) {
    if (kineticAnimFrame) cancelAnimationFrame(kineticAnimFrame);
    const start = state.kineticVal;
    const startTime = performance.now();
    const duration = 360;
    function step(now) {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      updateKinetic(Math.round(lerp(start, target, eased)));
      if (p < 1) kineticAnimFrame = requestAnimationFrame(step);
    }
    kineticAnimFrame = requestAnimationFrame(step);
  }

  // --------------------------------------------------------------------------
  // SCREEN 03 — ALL 9 LIVE CHAPTERS MAP
  // --------------------------------------------------------------------------
  function renderModules() {
    const list = document.getElementById("moduleList");
    if (!list) return;
    const doneSet = getCompletedSet();

    const filtered = state.filter === "all"
      ? MODULES
      : MODULES.filter((m) => m.arc === state.filter);

    list.innerHTML = filtered.map((m) => {
      const numStr = `0${m.num}`;
      const isDone = doneSet.has(m.num);
      const actionLabel = isDone ? "REVIEW →" : "READ →";

      return `
        <div class="mod-item is-featured ${isDone ? "is-done" : ""}" data-mod-num="${m.num}">
          <button type="button" class="mod-item-btn" data-mod-open="${m.num}">
            <div class="mod-icon-box accent-${m.accent}">${m.icon}</div>
            <div class="mod-body">
              <div class="mod-meta-top">
                <span class="mod-num mono">MOD. ${numStr}</span>
                <span class="mod-tag mono t-${m.accent}">${escapeHtml(m.tag)}</span>
                <span class="mod-time-meta mono">· ${escapeHtml(m.readTime)}</span>
                ${isDone ? '<span class="mod-done-badge mono">✓ DONE</span>' : ""}
              </div>
              <div class="mod-title">${escapeHtml(m.title)}</div>
              <div class="mod-short">${escapeHtml(m.purpose)}</div>
            </div>
            <span class="mod-action">${actionLabel}</span>
          </button>
        </div>
      `;
    }).join("");
  }

  // --------------------------------------------------------------------------
  // SCREEN 04 — INTERACTIVE CHAPTER READER (ALL 9 CHAPTERS × BOTH TRACKS)
  // --------------------------------------------------------------------------
  function renderChapterStrip() {
    const strip = document.getElementById("chapterStrip");
    if (!strip) return;
    const doneSet = getCompletedSet();

    const pills = MODULES.map((m) => {
      const active = m.num === state.readMod;
      const done = doneSet.has(m.num);
      return `
        <button type="button" class="chap-pill mono ${active ? "is-active" : ""} ${done ? "is-done" : ""}" data-mod-open="${m.num}" aria-current="${active ? "page" : "false"}">
          <span>0${m.num}</span>
          ${done ? '<span aria-hidden="true">✓</span>' : ""}
        </button>
      `;
    }).join("");

    strip.innerHTML = pills + `
      <button type="button" class="chap-pill is-compass mono" data-goto="5">COMPASS ↗</button>
    `;

    const activePill = strip.querySelector(".chap-pill.is-active");
    if (activePill && activePill.scrollIntoView) {
      activePill.scrollIntoView({ behavior: "instant", inline: "center", block: "nearest" });
    }
  }

  function renderGutCheck(mod) {
    const gc = mod.gutCheck;
    const key = `${STORAGE.gutBeforePrefix}${mod.num}_${state.track}`;
    const saved = safeRead(key);
    const val = saved !== null ? Number(saved) : 50;

    document.getElementById("rGutQuestion").textContent = gc.question;
    document.getElementById("rGutLeft").textContent = gc.leftLabel;
    document.getElementById("rGutRight").textContent = gc.rightLabel;

    const slider = document.getElementById("rGutSlider");
    const valEl = document.getElementById("rGutVal");
    const statusEl = document.getElementById("rGutStatus");
    if (slider) slider.value = String(val);
    if (valEl) valEl.textContent = `${val}%`;
    if (statusEl) {
      statusEl.textContent = saved !== null ? "LOGGED ✓" : "1 TAP TO LOG";
      statusEl.classList.toggle("is-logged", saved !== null);
    }
  }

  function renderMyths(mod, trackBit) {
    const allMyths = [
      ...mod.sharedMyths.map((x) => ({ ...x, trackOnly: false })),
      ...trackBit.myths.map((x) => ({ ...x, trackOnly: true })),
    ];

    const countEl = document.getElementById("rMythCount");
    if (countEl) countEl.textContent = `${allMyths.length} CARDS`;

    const stack = document.getElementById("rMythStack");
    if (!stack) return;

    stack.innerHTML = allMyths.map((item, idx) => `
      <div class="myth-card-item" data-myth-idx="${idx}">
        <button type="button" class="myth-card-btn" data-myth-flip="${idx}" aria-expanded="false">
          <div class="myth-card-header">
            <span class="mono myth-badge">${item.trackOnly ? escapeHtml(trackBit.label) : "COMMON MYTH"}</span>
            <span class="mono myth-flip-cue">TAP TO FLIP ↻</span>
          </div>
          <p class="myth-quote">“${escapeHtml(item.myth)}”</p>
        </button>
        <div class="myth-answer-panel" hidden>
          <span class="mono truth-label">THE OLDER VIEW</span>
          <p>${formatInline(item.truth)}</p>
        </div>
      </div>
    `).join("");
  }

  function renderPractice(mod) {
    const host = document.getElementById("rPracticeSection");
    if (!host) return;

    if (mod.practiceType === "flags" && mod.flagSorter) {
      renderFlagSorter(host, mod.flagSorter);
      return;
    }

    if (mod.practiceType === "letters" && mod.twoLetters) {
      renderTwoLetters(host, mod.twoLetters);
      return;
    }

    if (mod.dilemma) {
      renderDilemma(host, mod.dilemma);
      return;
    }

    host.innerHTML = "";
  }

  function renderDilemma(host, d) {
    const pickedChoice = d.choices.find((c) => c.id === state.dilemmaPick);

    host.innerHTML = `
      <div class="practice-card">
        <span class="mono practice-kicker">BEAT 03 · ${escapeHtml(d.kicker)}</span>
        <h3 class="practice-title">What’s your real instinct here?</h3>
        <p class="practice-scenario">${escapeHtml(d.scenario)}</p>

        <div class="dilemma-choices" role="group" aria-label="Choose your instinct">
          ${d.choices.map((c, idx) => {
            const letter = ["A", "B", "C"][idx] || String(idx + 1);
            const picked = state.dilemmaPick === c.id;
            return `
              <button type="button" class="dilemma-choice-btn ${picked ? "is-picked" : ""}" data-dilemma-pick="${c.id}" aria-pressed="${picked ? "true" : "false"}">
                <span class="choice-letter mono">${letter}</span>
                <span>${escapeHtml(c.label)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${pickedChoice ? `
          <div class="dilemma-reveal">
            <span class="mono reveal-kicker">TORAH + CLINICAL LENS</span>
            <p>${formatInline(pickedChoice.lens)}</p>
          </div>

          ${!state.dilemmaTwistOpen ? `
            <button type="button" class="twist-trigger-btn mono" id="dilemmaTwistBtn">DROP THE TWIST ⚡</button>
          ` : `
            <div class="twist-panel">
              <span class="mono twist-kicker">⚡ PLOT TWIST</span>
              <p class="twist-fact">${escapeHtml(d.twistFact)}</p>
              <p class="twist-ask">${escapeHtml(d.twistAsk)}</p>
              <p class="twist-insight">${formatInline(d.twistInsight)}</p>
            </div>
          `}
        ` : ""}
      </div>
    `;
  }

  function renderFlagSorter(host, fs) {
    const savedMap = getFlagsMap();
    const sortedCount = fs.items.filter((it) => Boolean(savedMap[it.id])).length;

    host.innerHTML = `
      <div class="practice-card" id="flagSorterCard">
        <span class="mono practice-kicker">BEAT 03 · ${escapeHtml(fs.kicker)}</span>
        <h3 class="practice-title">${escapeHtml(fs.title)}</h3>
        <p class="practice-scenario">${escapeHtml(fs.intro)}</p>

        <div class="flags-tally-bar mono">
          <span>TAP TO CLASSIFY EACH MOMENT</span>
          <span id="flagsTallyCount">${sortedCount} / ${fs.items.length} CHECKED</span>
        </div>

        <div class="flags-list">
          ${fs.items.map((it, idx) => {
            const pick = savedMap[it.id] || null;
            const matched = pick === it.answer;
            return `
              <div class="flag-item" data-flag-id="${it.id}">
                <p class="flag-situation"><span class="mono">0${idx + 1}.</span> ${escapeHtml(it.situation)}</p>
                <div class="flag-btn-row" role="group" aria-label="Classify scenario ${idx + 1}">
                  <button type="button" class="flag-pick-btn mono ${pick === "green" ? "is-active-green" : ""}" data-flag-pick="${it.id}:green" aria-pressed="${pick === "green"}">GREEN FLAG</button>
                  <button type="button" class="flag-pick-btn mono ${pick === "pause" ? "is-active-pause" : ""}" data-flag-pick="${it.id}:pause" aria-pressed="${pick === "pause"}">PAUSE &amp; TALK</button>
                  <button type="button" class="flag-pick-btn mono ${pick === "red" ? "is-active-red" : ""}" data-flag-pick="${it.id}:red" aria-pressed="${pick === "red"}">HARD RED FLAG</button>
                </div>
                ${pick ? `
                  <div class="flag-feedback ans-${it.answer}">
                    <span class="mono flag-verdict">${matched ? "✓ MATCHED · " : "EXPERT LENS · "}${escapeHtml(it.answerLabel)}</span>
                    <div>${formatInline(it.why)}</div>
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>

        <div class="safety-note-box">
          <strong>Important boundary:</strong> ${escapeHtml(fs.safetyNote)}
        </div>
      </div>
    `;
  }

  function renderTwoLetters(host, tl) {
    host.innerHTML = `
      <div class="practice-card" id="twoLettersCard">
        <span class="mono practice-kicker">BEAT 03 · ${escapeHtml(tl.kicker)}</span>
        <h3 class="practice-title">${escapeHtml(tl.title)}</h3>
        <p class="practice-scenario">${escapeHtml(tl.intro)}</p>

        <div class="letters-grid">
          ${tl.pair.map((ltr, idx) => {
            const open = Boolean(state.letterOpen[ltr.id]);
            const label = idx === 0 ? "LETTER A" : "LETTER B";
            return `
              <div class="letter-card" data-letter-id="${ltr.id}">
                <div>
                  <span class="mono letter-label">${label} · THE SITUATION</span>
                  <p class="letter-situation">“${escapeHtml(ltr.situation)}”</p>
                </div>
                <div>
                  <button type="button" class="letter-reply-btn mono ${open ? "is-open" : ""}" data-letter-toggle="${ltr.id}" aria-expanded="${open ? "true" : "false"}">
                    ${open ? `HIDE ${label} REPLY −` : `READ ${label} REPLY →`}
                  </button>
                  ${open ? `
                    <div class="letter-reply-box">
                      <span class="mono reveal-kicker">${label} · REPLY</span>
                      <p style="margin:0">${escapeHtml(ltr.reply)}</p>
                    </div>
                  ` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>

        ${!state.letterTwistOpen ? `
          <button type="button" class="twist-trigger-btn mono" id="letterTwistBtn">CHANGE ONE FACT IN LETTER B ⚡</button>
        ` : `
          <div class="twist-panel">
            <span class="mono twist-kicker">⚡ ONE FACT CHANGES</span>
            <p class="twist-fact">${escapeHtml(tl.changeFact)}</p>
            <p class="twist-ask">${escapeHtml(tl.closeQuestion)}</p>
            <p class="twist-insight">${formatInline(tl.clinicalInsight)}</p>
          </div>
        `}
      </div>
    `;
  }

  function renderAfterShiftBox(mod) {
    const box = document.getElementById("rAfterShiftBox");
    const list = document.getElementById("rAfterSlidersList");
    if (!box || !list) return;

    if (mod.num !== TOTAL_MODS) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    // Show key anchor modules (1, 4, 5, 8, 9) plus any module where user explicitly logged a Before slider
    const anchorNums = new Set([1, 4, 5, 8, 9]);
    MODULES.forEach((m) => {
      if (safeRead(`${STORAGE.gutBeforePrefix}${m.num}_${state.track}`) !== null) {
        anchorNums.add(m.num);
      }
    });

    const rows = Array.from(anchorNums).sort((a, b) => a - b).map((num) => {
      const m = MODULES[num - 1];
      const beforeRaw = safeRead(`${STORAGE.gutBeforePrefix}${num}_${state.track}`);
      const afterRaw = safeRead(`${STORAGE.gutAfterPrefix}${num}_${state.track}`);
      const beforeVal = beforeRaw !== null ? Number(beforeRaw) : 50;
      const afterVal = afterRaw !== null ? Number(afterRaw) : beforeVal;
      return `
        <div class="after-slider-row">
          <div class="after-slider-top">
            <span>0${num}. ${escapeHtml(m.gutCheck.shortTitle)}</span>
            <span class="mono" id="afterReadout_${num}">BEFORE ${beforeVal}% → NOW ${afterVal}%</span>
          </div>
          <input type="range" class="swiss-range" min="0" max="100" step="1" value="${afterVal}" data-after-mod="${num}" aria-label="After course belief for chapter ${num}" />
          <div class="shift-poles-mini mono">
            <span>${escapeHtml(m.gutCheck.leftLabel)}</span>
            <span>${escapeHtml(m.gutCheck.rightLabel)}</span>
          </div>
        </div>
      `;
    }).join("");

    list.innerHTML = rows;
  }

  function renderReader() {
    const mod = MODULES[state.readMod - 1] || MODULES[0];
    const trackBit = mod.track[state.track];
    const doneSet = getCompletedSet();

    renderChapterStrip();

    document.getElementById("rModNum").textContent = mod.numLabel;
    document.getElementById("rTrackBadge").textContent = state.track === "women" ? "YOUNG WOMAN TRACK" : "YOUNG MAN TRACK";
    document.getElementById("rReadTime").textContent = `~${mod.readTime.toUpperCase()} CHAPTER`;
    const donePill = document.getElementById("rDonePill");
    if (donePill) donePill.hidden = !doneSet.has(mod.num);

    document.getElementById("rTitle").textContent = mod.title;
    document.getElementById("rHook").textContent = `“${mod.hook}”`;

    // Beat 1
    renderGutCheck(mod);

    // Beat 2
    document.getElementById("rDiagramStage").innerHTML = mod.diagramSvg;
    document.getElementById("rDiagramCaption").textContent = mod.diagramCaption;
    document.getElementById("rProse").innerHTML = mod.prose.map((p) => `<p>${escapeHtml(p)}</p>`).join("");

    document.getElementById("rTrackCalloutLabel").textContent = trackBit.label;
    document.getElementById("rTrackCalloutBody").innerHTML = trackBit.prose.map((p) => `<p>${escapeHtml(p)}</p>`).join("");

    renderMyths(mod, trackBit);

    // Beat 3
    renderPractice(mod);

    // Module 9 After Shift check-in
    renderAfterShiftBox(mod);

    // Beat 4 Reflection
    document.getElementById("rReflectionPrompt").textContent = trackBit.reflect;
    const rInput = document.getElementById("rReflectionInput");
    const rStatus = document.getElementById("rSaveStatus");
    const rErrBanner = document.getElementById("rSaveErrorBanner");
    const savedVal = safeRead(`${STORAGE.reflectPrefix}${mod.num}_${state.track}`) || "";
    rInput.value = savedVal;
    if (rErrBanner) {
      rErrBanner.hidden = true;
      rErrBanner.textContent = "";
    }
    if (rStatus) {
      rStatus.classList.remove("is-error");
      rStatus.textContent = savedVal.trim() ? "SAVED ON THIS DEVICE" : "NOT SAVED YET";
      rStatus.classList.toggle("is-saved", Boolean(savedVal.trim()));
    }

    // Go Deeper Accordion (ALWAYS collapsed by default!)
    const allSources = [...mod.sources, ...(trackBit.extraSources || [])];
    const clinicalNotes = mod.clinicalNotes || [];
    const srcBtn = document.getElementById("rSourcesBtn");
    const srcPanel = document.getElementById("rSourcesPanel");
    srcPanel.hidden = true;
    srcBtn.setAttribute("aria-expanded", "false");
    srcBtn.querySelector(".acc-plus").textContent = "+";
    document.getElementById("rSourcesCount").textContent = `Sources, Classical Texts (${allSources.length}) & Clinical Notes (${clinicalNotes.length})`;

    const clinBlock = document.getElementById("rClinicalBlock");
    const clinList = document.getElementById("rClinicalList");
    if (clinBlock && clinList) {
      clinBlock.hidden = clinicalNotes.length === 0;
      clinList.innerHTML = clinicalNotes.map((cn) => `
        <li class="clinical-item">
          <div class="clinical-ref">${escapeHtml(cn.ref)}</div>
          <p class="clinical-en">${formatInline(cn.en)}</p>
        </li>
      `).join("");
    }

    document.getElementById("rSourcesList").innerHTML = allSources.map((s) => `
      <li class="source-item">
        <div class="source-ref">${escapeHtml(s.ref)}</div>
        ${s.he ? `<div class="source-he" lang="he">${escapeHtml(s.he)}</div>` : ""}
        <p class="source-en">${escapeHtml(s.en)}</p>
        <a class="source-link" href="${escapeHtml(s.href)}" target="_blank" rel="noopener noreferrer">READ ON ${escapeHtml(s.site).toUpperCase()} ↗</a>
      </li>
    `).join("");

    document.getElementById("rTakeaway").textContent = mod.takeaway;

    // Prev / Continue buttons
    const prevModBtn = document.getElementById("rPrevModBtn");
    const nextModLabel = document.getElementById("rNextModLabel");
    if (prevModBtn) prevModBtn.disabled = mod.num === 1;
    if (nextModLabel) {
      if (mod.num < TOTAL_MODS) {
        nextModLabel.textContent = `Mark Complete & Continue to Module 0${mod.num + 1}`;
      } else {
        nextModLabel.textContent = "Complete Course & Open My Compass";
      }
    }
  }

  // --------------------------------------------------------------------------
  // SCREEN 05 — MY BUILDING FOREVER COMPASS
  // --------------------------------------------------------------------------
  function renderCompass() {
    const doneSet = getCompletedSet();
    const trackLabel = state.track === "women" ? "YOUNG WOMAN TRACK" : "YOUNG MAN TRACK";

    document.getElementById("cTrackBadge").textContent = trackLabel;
    document.getElementById("cProgressBadge").textContent = `${doneSet.size} / ${TOTAL_MODS} COMPLETE`;
    document.getElementById("cEpilogueIntro").textContent = COURSE.epilogueIntro;

    // 1. Gut-Check Shifts
    const shiftsHost = document.getElementById("cShiftsList");
    if (shiftsHost) {
      const logged = MODULES.filter((m) => {
        return (
          safeRead(`${STORAGE.gutBeforePrefix}${m.num}_${state.track}`) !== null ||
          safeRead(`${STORAGE.gutAfterPrefix}${m.num}_${state.track}`) !== null
        );
      });
      const showMods = logged.length > 0 ? logged : [MODULES[0], MODULES[3], MODULES[4], MODULES[7], MODULES[8]];

      shiftsHost.innerHTML = showMods.map((m) => {
        const bRaw = safeRead(`${STORAGE.gutBeforePrefix}${m.num}_${state.track}`);
        const aRaw = safeRead(`${STORAGE.gutAfterPrefix}${m.num}_${state.track}`);
        const bVal = bRaw !== null ? Number(bRaw) : 50;
        const aVal = aRaw !== null ? Number(aRaw) : bVal;
        const delta = aVal - bVal;
        const deltaTxt = aRaw === null && bRaw === null
          ? "NOT LOGGED YET"
          : (aRaw === null ? `BEFORE ${bVal}%` : `BEFORE ${bVal}% → NOW ${aVal}% (${delta >= 0 ? "+" : ""}${delta})`);

        return `
          <div class="shift-row">
            <div class="shift-row-top">
              <span>0${m.num}. ${escapeHtml(m.gutCheck.shortTitle)}</span>
              <span class="mono">${deltaTxt}</span>
            </div>
            <div class="shift-bar-track" aria-hidden="true">
              <span class="shift-dot-before" style="left:${bVal}%" title="Before: ${bVal}%"></span>
              <span class="shift-dot-after" style="left:${aVal}%" title="Now: ${aVal}%"></span>
            </div>
            <div class="shift-poles-mini mono">
              <span>${escapeHtml(m.gutCheck.leftLabel)}</span>
              <span>${escapeHtml(m.gutCheck.rightLabel)}</span>
            </div>
          </div>
        `;
      }).join("");
    }

    // 2. Reflections across all 9 chapters
    const refHost = document.getElementById("cReflectionsList");
    if (refHost) {
      refHost.innerHTML = MODULES.map((m) => {
        const prompt = m.track[state.track].reflect;
        const answer = (safeRead(`${STORAGE.reflectPrefix}${m.num}_${state.track}`) || "").trim();
        return `
          <div class="compass-ref-item ${answer ? "" : "is-empty"}">
            <div class="compass-ref-head mono">
              <span>MOD. 0${m.num} · ${escapeHtml(m.short.toUpperCase())}</span>
              <button type="button" class="compass-jump-btn no-print mono" data-jump-reflect="${m.num}">
                ${answer ? "EDIT →" : "WRITE →"}
              </button>
            </div>
            <p class="compass-ref-prompt">${escapeHtml(prompt)}</p>
            ${answer ? `<p class="compass-ref-answer">${escapeHtml(answer)}</p>` : `<p class="compass-ref-prompt" style="margin:0;opacity:0.75">No note saved yet for this chapter.</p>`}
          </div>
        `;
      }).join("");
    }

    // 3. Four Next Steps
    const nextHost = document.getElementById("cNextStepsList");
    if (nextHost) {
      nextHost.innerHTML = COURSE.nextSteps.map((ns, idx) => `
        <div class="next-step-card">
          <h4><span class="mono">0${idx + 1}.</span> ${escapeHtml(ns.title)}</h4>
          <p>${escapeHtml(ns.detail)}</p>
        </div>
      `).join("");
    }

    // Footnote
    const foot = document.getElementById("cFootnote");
    if (foot) {
      foot.textContent = `${COURSE.notAPsak} · Saved privately in this browser — bring a printed copy to a trusted mentor, therapist, or rav.`;
    }
  }

  // --------------------------------------------------------------------------
  // EVENT WIRING & INITIALIZATION
  // --------------------------------------------------------------------------
  function init() {
    document.addEventListener("click", (e) => {
      // Brand home resets reflection anchor so clicking logo goes cleanly to Cover
      if (e.target.closest("#brandHomeBtn")) {
        state.lastSection = "top";
        safeWrite(STORAGE.section, "top");
        goToScreen(1);
        return;
      }

      const gotoBtn = e.target.closest("[data-goto]");
      if (gotoBtn) {
        const dest = Number(gotoBtn.dataset.goto);
        if (dest !== 4) {
          state.lastSection = "top";
          safeWrite(STORAGE.section, "top");
        }
        goToScreen(dest);
        return;
      }

      const trackBtn = e.target.closest("[data-track-pick]");
      if (trackBtn) {
        setTrack(trackBtn.dataset.trackPick);
        return;
      }

      const presetBtn = e.target.closest("[data-slider-preset]");
      if (presetBtn) {
        animateKineticTo(Number(presetBtn.dataset.sliderPreset));
        return;
      }

      const filterBtn = e.target.closest("[data-mod-filter]");
      if (filterBtn) {
        state.filter = filterBtn.dataset.modFilter;
        document.querySelectorAll(".filter-pill").forEach((pill) => {
          const active = pill.dataset.modFilter === state.filter;
          pill.classList.toggle("is-active", active);
          pill.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderModules();
        return;
      }

      const openModBtn = e.target.closest("[data-mod-open]");
      if (openModBtn) {
        openModule(Number(openModBtn.dataset.modOpen), "top");
        return;
      }

      const jumpRefBtn = e.target.closest("[data-jump-reflect]");
      if (jumpRefBtn) {
        openModule(Number(jumpRefBtn.dataset.jumpReflect), "reflection");
        return;
      }

      // Myth Card Flip
      const mythBtn = e.target.closest("[data-myth-flip]");
      if (mythBtn) {
        const card = mythBtn.closest(".myth-card-item");
        const panel = card && card.querySelector(".myth-answer-panel");
        const cue = mythBtn.querySelector(".myth-flip-cue");
        if (card && panel) {
          const opening = panel.hidden;
          panel.hidden = !opening;
          card.classList.toggle("is-flipped", opening);
          mythBtn.setAttribute("aria-expanded", String(opening));
          if (cue) cue.textContent = opening ? "HIDE −" : "TAP TO FLIP ↻";
        }
        return;
      }

      // Dilemma Choice Pick
      const dilBtn = e.target.closest("[data-dilemma-pick]");
      if (dilBtn) {
        state.dilemmaPick = dilBtn.dataset.dilemmaPick;
        const mod = MODULES[state.readMod - 1];
        if (mod) renderPractice(mod);
        return;
      }

      // Dilemma Twist Trigger
      if (e.target.closest("#dilemmaTwistBtn")) {
        state.dilemmaTwistOpen = true;
        const mod = MODULES[state.readMod - 1];
        if (mod) renderPractice(mod);
        return;
      }

      // Green / Pause / Hard Red Flag Pick
      const flagBtn = e.target.closest("[data-flag-pick]");
      if (flagBtn) {
        const [itemId, pick] = flagBtn.dataset.flagPick.split(":");
        saveFlagPick(itemId, pick);
        const mod = MODULES[state.readMod - 1];
        if (mod) renderPractice(mod);
        return;
      }

      // Module 8 Two-Letter Individual Reply Toggle
      const ltrBtn = e.target.closest("[data-letter-toggle]");
      if (ltrBtn) {
        const id = ltrBtn.dataset.letterToggle;
        state.letterOpen[id] = !state.letterOpen[id];
        const mod = MODULES[state.readMod - 1];
        if (mod) renderPractice(mod);
        return;
      }

      // Module 8 Two-Letter Change One Fact Twist
      if (e.target.closest("#letterTwistBtn")) {
        state.letterTwistOpen = true;
        const mod = MODULES[state.readMod - 1];
        if (mod) renderPractice(mod);
        return;
      }
    });

    // Resume Banner CTA on Screen 1
    document.getElementById("homeResumeBtn")?.addEventListener("click", () => {
      openModule(state.readMod, state.lastSection);
    });

    // Screen 2 -> Module 1 CTA
    document.getElementById("startMod1Btn")?.addEventListener("click", () => {
      openModule(1, "top");
    });

    // Masthead & inline track switches
    document.getElementById("mastheadTrackBtn")?.addEventListener("click", () => {
      setTrack(state.track === "men" ? "women" : "men");
    });
    document.getElementById("rInlineTrackSwitch")?.addEventListener("click", () => {
      setTrack(state.track === "men" ? "women" : "men");
    });

    // Bottom stepper arrows
    document.getElementById("prevScreenBtn")?.addEventListener("click", () => goToScreen(state.screen - 1));
    document.getElementById("nextScreenBtn")?.addEventListener("click", () => goToScreen(state.screen + 1));

    // Cover motion toggle
    const coverMotionBtn = document.getElementById("coverMotionBtn");
    const coverPoster = document.getElementById("coverPoster");
    const coverMotionLabel = document.getElementById("coverMotionLabel");
    if (coverMotionBtn && coverPoster) {
      coverMotionBtn.addEventListener("click", () => {
        state.coverPaused = !state.coverPaused;
        coverPoster.classList.toggle("motion-paused", state.coverPaused);
        coverMotionBtn.setAttribute("aria-pressed", String(state.coverPaused));
        if (coverMotionLabel) coverMotionLabel.textContent = state.coverPaused ? "PAUSED" : "LOOP ON";
      });
    }

    // Screen 2 Kinetic Slider
    document.getElementById("kineticSlider")?.addEventListener("input", (e) => {
      if (kineticAnimFrame) cancelAnimationFrame(kineticAnimFrame);
      updateKinetic(e.target.value);
    });

    // Beat 1 Gut-Check Slider
    document.getElementById("rGutSlider")?.addEventListener("input", (e) => {
      const val = Number(e.target.value);
      const valEl = document.getElementById("rGutVal");
      const statusEl = document.getElementById("rGutStatus");
      if (valEl) valEl.textContent = `${val}%`;
      const ok = safeWrite(`${STORAGE.gutBeforePrefix}${state.readMod}_${state.track}`, String(val));
      if (statusEl && ok) {
        statusEl.textContent = "LOGGED ✓";
        statusEl.classList.add("is-logged");
      }
    });

    // Module 9 After-Course Sliders (delegated input)
    document.getElementById("rAfterSlidersList")?.addEventListener("input", (e) => {
      const input = e.target.closest("[data-after-mod]");
      if (!input) return;
      const num = Number(input.dataset.afterMod);
      const val = Number(input.value);
      safeWrite(`${STORAGE.gutAfterPrefix}${num}_${state.track}`, String(val));
      const beforeRaw = safeRead(`${STORAGE.gutBeforePrefix}${num}_${state.track}`);
      const beforeVal = beforeRaw !== null ? Number(beforeRaw) : 50;
      const readout = document.getElementById(`afterReadout_${num}`);
      if (readout) readout.textContent = `BEFORE ${beforeVal}% → NOW ${val}%`;
    });

    // Beat 4 Quiet Reflection Autosave (TRUTHFUL STORAGE VERIFICATION + EXACT RESUME)
    const rInput = document.getElementById("rReflectionInput");
    const rStatus = document.getElementById("rSaveStatus");
    const rErrBanner = document.getElementById("rSaveErrorBanner");
    if (rInput) {
      rInput.addEventListener("focus", () => {
        state.lastSection = "reflection";
        safeWrite(STORAGE.track, state.track);
        safeWrite(STORAGE.readMod, String(state.readMod));
        safeWrite(STORAGE.screen, "4");
        safeWrite(STORAGE.section, "reflection");
      });

      rInput.addEventListener("input", () => {
        const key = `${STORAGE.reflectPrefix}${state.readMod}_${state.track}`;
        const savedOk = safeWrite(key, rInput.value);
        state.lastSection = "reflection";
        safeWrite(STORAGE.track, state.track);
        safeWrite(STORAGE.readMod, String(state.readMod));
        safeWrite(STORAGE.screen, "4");
        safeWrite(STORAGE.section, "reflection");

        if (!savedOk) {
          // Retain learner text untouched inside textarea, never claim saved, show exact verbatim warning!
          if (rStatus) {
            rStatus.classList.remove("is-saved");
            rStatus.classList.add("is-error");
            rStatus.textContent = "NOT SAVED";
          }
          if (rErrBanner) {
            rErrBanner.textContent = "This edit couldn’t be saved. Copy it before leaving.";
            rErrBanner.hidden = false;
          }
        } else {
          const hasText = Boolean(rInput.value.trim());
          if (rErrBanner) {
            rErrBanner.hidden = true;
            rErrBanner.textContent = "";
          }
          if (rStatus) {
            rStatus.classList.remove("is-error");
            rStatus.classList.toggle("is-saved", hasText);
            rStatus.textContent = hasText ? "SAVED ON THIS DEVICE" : "NOT SAVED YET";
          }
          updateProgressUI();
        }
      });
    }

    // Go Deeper Accordion
    const srcBtn = document.getElementById("rSourcesBtn");
    const srcPanel = document.getElementById("rSourcesPanel");
    if (srcBtn && srcPanel) {
      srcBtn.addEventListener("click", () => {
        const open = srcPanel.hidden;
        srcPanel.hidden = !open;
        srcBtn.setAttribute("aria-expanded", String(open));
        srcBtn.querySelector(".acc-plus").textContent = open ? "−" : "+";
      });
    }

    // Reader Ordinary Continue Path (Module 1 -> 2 -> ... -> 9 -> My Compass)
    document.getElementById("rPrevModBtn")?.addEventListener("click", () => {
      if (state.readMod > 1) openModule(state.readMod - 1, "top");
    });

    document.getElementById("rNextModBtn")?.addEventListener("click", () => {
      markModuleComplete(state.readMod);
      if (state.readMod < TOTAL_MODS) {
        openModule(state.readMod + 1, "top");
      } else {
        state.lastSection = "top";
        safeWrite(STORAGE.section, "top");
        goToScreen(5);
      }
    });

    // Compass Print Button
    document.getElementById("cPrintBtn")?.addEventListener("click", () => {
      window.print();
    });

    // Keyboard Left/Right Screen Navigation (disabled inside inputs/textareas)
    document.addEventListener("keydown", (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowRight") goToScreen(state.screen + 1);
      if (e.key === "ArrowLeft") goToScreen(state.screen - 1);
    });

    // Initial Render
    setTrack(state.track);
    updateKinetic(0);
    updateProgressUI();

    // Honor URL hash (#s1..#s5) OR restore directly to exact Track + Module + Reflection if closed mid-reflection!
    const hashMatch = (window.location.hash || "").match(/^#s([1-5])$/);
    let initialScreen = hashMatch ? Number(hashMatch[1]) : 1;
    if (!hashMatch && state.lastSection === "reflection") {
      initialScreen = 4;
    }

    goToScreen(initialScreen, false, !(initialScreen === 4 && state.lastSection === "reflection"));

    if (initialScreen === 4 && state.lastSection === "reflection") {
      requestAnimationFrame(() => {
        const rBox = document.getElementById("rReflectionBox");
        if (rBox) rBox.scrollIntoView({ behavior: "instant", block: "center" });
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
