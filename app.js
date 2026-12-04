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
  const TOTAL_SCREENS = 6;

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
    bookmarksPrefix: "bf_full_v1_bookmarks_",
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
    // Real Situations searchable library state
    sitQuery: "",
    sitStage: "all",
    sitOpenIds: new Set(["sit-24"]),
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

  function toggleModuleComplete(modNum) {
    const num = Number(modNum);
    const set = getCompletedSet();
    const wasDone = set.has(num);
    if (wasDone) {
      set.delete(num);
    } else {
      set.add(num);
    }
    const ok = safeWrite(
      `${STORAGE.completedPrefix}${state.track}`,
      JSON.stringify(Array.from(set).sort((a, b) => a - b))
    );
    if (!ok) {
      showBookmarkError("Could not save chapter completion in this browser (storage blocked or full).", "rBookmarkErrorBanner");
      return wasDone;
    }
    clearBookmarkErrors();
    updateProgressUI();
    return !wasDone;
  }

  // --------------------------------------------------------------------------
  // BOOKMARKS (SAVED HIGHLIGHTS -> MY COMPASS)
  // --------------------------------------------------------------------------
  function getBookmarks(track = state.track) {
    const arr = readJson(`${STORAGE.bookmarksPrefix}${track}`, []);
    if (!Array.isArray(arr)) return [];
    return arr.filter((item) => item && typeof item.id === "string" && typeof item.modNum === "number");
  }

  function isBookmarked(id, track = state.track) {
    return getBookmarks(track).some((item) => item.id === id);
  }

  function showBookmarkError(msg, bannerId = "rBookmarkErrorBanner") {
    const el = document.getElementById(bannerId);
    if (el) {
      el.textContent = msg;
      el.hidden = false;
    }
  }

  function clearBookmarkErrors() {
    ["rBookmarkErrorBanner", "cBookmarkErrorBanner"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.hidden = true;
        el.textContent = "";
      }
    });
  }

  function toggleBookmark(entry, bannerId = "rBookmarkErrorBanner") {
    const current = getBookmarks();
    const existsIdx = current.findIndex((item) => item.id === entry.id);
    const next = existsIdx >= 0
      ? current.filter((item) => item.id !== entry.id)
      : [...current, { ...entry, savedAt: Date.now() }];

    const ok = safeWrite(`${STORAGE.bookmarksPrefix}${state.track}`, JSON.stringify(next));
    if (!ok) {
      showBookmarkError("Could not save bookmark in this browser — storage appears blocked or full.", bannerId);
      return { ok: false, saved: existsIdx >= 0 };
    }
    clearBookmarkErrors();
    updateDashSavedCount();
    return { ok: true, saved: existsIdx < 0 };
  }

  function removeBookmarkById(id) {
    const current = getBookmarks();
    const next = current.filter((item) => item.id !== id);
    const ok = safeWrite(`${STORAGE.bookmarksPrefix}${state.track}`, JSON.stringify(next));
    if (!ok) {
      showBookmarkError("Could not update saved highlights — browser storage appears blocked.", "cBookmarkErrorBanner");
      return false;
    }
    clearBookmarkErrors();
    updateDashSavedCount();
    return true;
  }

  function bookmarkSvg(filled) {
    return `<svg class="bookmark-icon" viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M5 3.25A1.25 1.25 0 0 1 6.25 2h7.5A1.25 1.25 0 0 1 15 3.25v14.1a.5.5 0 0 1-.8.4L10 14.55l-4.2 3.2a.5.5 0 0 1-.8-.4V3.25Z" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>`;
  }

  function syncBookmarkButton(btn, saved, itemName) {
    if (!btn) return;
    btn.classList.toggle("is-saved", saved);
    btn.setAttribute("aria-pressed", saved ? "true" : "false");
    btn.setAttribute("aria-label", saved ? `Remove ${itemName} from My Compass` : `Save ${itemName} to My Compass`);
    btn.setAttribute("title", saved ? "Saved in My Compass (tap to remove)" : "Save to My Compass");
    btn.innerHTML = bookmarkSvg(saved);
  }

  function updateDashSavedCount() {
    const count = getBookmarks().length;
    const btn = document.getElementById("rDashSavedBtn");
    const countEl = document.getElementById("rDashSavedCount");
    if (countEl) countEl.textContent = String(count);
    if (btn) btn.hidden = count === 0;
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
    if (num === 6) renderSituations();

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

    const hasAnchorScroll = section === "reflection" || section === "decode" || section === "takeaway";
    goToScreen(4, true, !hasAnchorScroll);

    if (hasAnchorScroll) {
      requestAnimationFrame(() => {
        const targetMap = {
          reflection: "rReflectionBox",
          decode: "rDecodeSection",
          takeaway: "rTakeaway",
        };
        const el = document.getElementById(targetMap[section]);
        if (el) el.scrollIntoView({ behavior: "instant", block: "center" });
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
    if (state.screen === 6) renderSituations();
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
  function renderProgressDashes(mod, doneSet) {
    const host = document.getElementById("rProgressDashes");
    const posEl = document.getElementById("rDashPos");
    const doneEl = document.getElementById("rDashDone");
    if (posEl) posEl.textContent = `CH. 0${mod.num} OF 0${TOTAL_MODS}`;
    if (doneEl) doneEl.textContent = `${doneSet.size} / ${TOTAL_MODS} DONE`;
    updateDashSavedCount();
    if (!host) return;

    host.innerHTML = MODULES.map((m) => {
      const isCurrent = m.num === mod.num;
      const isDone = doneSet.has(m.num);
      const cls = [
        "reader-dash-btn",
        isDone ? "is-done" : "is-remaining",
        isCurrent ? "is-current" : "",
      ].filter(Boolean).join(" ");
      const statusTxt = isCurrent
        ? (isDone ? "current, completed" : "current chapter")
        : (isDone ? "completed" : "not completed");
      return `
        <button type="button" class="${cls}" data-mod-open="${m.num}" aria-label="Chapter 0${m.num}: ${escapeHtml(m.short)} (${statusTxt})" ${isCurrent ? 'aria-current="step"' : ""}>
          <span class="reader-dash-bar-fill" aria-hidden="true"></span>
        </button>
      `;
    }).join("");
  }

  function renderSpectrumCard(mod) {
    const host = document.getElementById("rSpectrumSection");
    if (!host) return;
    const sp = mod.spectrum;
    if (!sp) {
      host.hidden = true;
      host.innerHTML = "";
      return;
    }

    const saved = isBookmarked(sp.id);
    host.hidden = false;
    host.innerHTML = `
      <div class="spectrum-card" data-spectrum-id="${escapeHtml(sp.id)}">
        <div class="spectrum-header">
          <div class="spectrum-header-copy">
            <span class="mono spectrum-kicker">${escapeHtml(sp.kicker)}</span>
            <h3 class="spectrum-title">${escapeHtml(sp.title)}</h3>
            <p class="spectrum-intro">${escapeHtml(sp.intro)}</p>
          </div>
          <button
            type="button"
            class="bookmark-btn bookmark-btn-light no-print ${saved ? "is-saved" : ""}"
            data-bookmark-spectrum="${mod.num}"
            aria-pressed="${saved ? "true" : "false"}"
            aria-label="${saved ? `Remove ${escapeHtml(sp.title)} from Clarity Sheet` : `Save ${escapeHtml(sp.title)} to Clarity Sheet`}"
            title="${saved ? "Saved to Clarity Sheet" : "Save to Clarity Sheet"}"
          >${bookmarkSvg(saved)}</button>
        </div>
        <div class="spectrum-cases">
          ${sp.cases.map((c) => `
            <div class="spectrum-case">
              <div class="mono spectrum-case-label">${escapeHtml(c.label)}</div>
              <p class="spectrum-case-sit">${escapeHtml(c.situation)}</p>
              <p class="spectrum-case-read">${escapeHtml(c.read)}</p>
            </div>
          `).join("")}
        </div>
        <div class="spectrum-anchors">
          ${sp.anchors.map((a) => `
            <div class="spectrum-anchor">
              <h4 class="spectrum-anchor-head">${escapeHtml(a.heading)}</h4>
              <p class="spectrum-anchor-body">${escapeHtml(a.body)}</p>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderDecodeCard(mod) {
    const host = document.getElementById("rDecodeSection");
    if (!host) return;
    const dec = mod.decode;
    if (!dec) {
      host.hidden = true;
      host.innerHTML = "";
      return;
    }

    const saved = isBookmarked(dec.id);
    const accentClass = dec.accent === "clay" ? "decode-accent-clay" : "decode-accent-aegean";

    host.hidden = false;
    host.innerHTML = `
      <div class="decode-card ${accentClass}" data-decode-id="${escapeHtml(dec.id)}">
        <div class="decode-header">
          <div class="decode-header-copy">
            <span class="mono decode-kicker">${escapeHtml(dec.kicker)}</span>
            <h3 class="decode-title">${escapeHtml(dec.title)}</h3>
            <p class="decode-subtitle">${escapeHtml(dec.subtitle)}</p>
          </div>
          <button type="button" class="bookmark-btn bookmark-btn-header no-print ${saved ? "is-saved" : ""}" data-bookmark-decode="${mod.num}" aria-pressed="${saved ? "true" : "false"}" aria-label="${saved ? `Remove ${escapeHtml(dec.title)} from My Compass` : `Save ${escapeHtml(dec.title)} to My Compass`}" title="${saved ? "Saved in My Compass (tap to remove)" : "Save to My Compass"}">
            ${bookmarkSvg(saved)}
          </button>
        </div>
        <div class="decode-body">
          ${dec.rows.map((row, idx) => `
            <div class="decode-row">
              <div class="decode-row-term">
                <span class="mono decode-row-idx">0${idx + 1}</span>
                <strong>${escapeHtml(row.term)}</strong>
              </div>
              <p class="decode-row-meaning">${escapeHtml(row.meaning)}</p>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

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
        <span class="mono practice-kicker">${escapeHtml(d.kicker)}</span>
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
        <span class="mono practice-kicker">${escapeHtml(fs.kicker)}</span>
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
        <span class="mono practice-kicker">${escapeHtml(tl.kicker)}</span>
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

    clearBookmarkErrors();
    renderProgressDashes(mod, doneSet);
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

    renderSpectrumCard(mod);
    renderDecodeCard(mod);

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
        ${s.href ? `<a class="source-link" href="${escapeHtml(s.href)}" target="_blank" rel="noopener noreferrer">${/^pending/i.test(s.site || "") ? "SECONDARY ESSAY" : `READ ON ${escapeHtml(s.site).toUpperCase()}`} ↗</a>` : ""}
      </li>
    `).join("");

    document.getElementById("rTakeaway").textContent = mod.takeaway;

    // Sync Bookmark button states for Chapter Prompt and Key Takeaway
    syncBookmarkButton(
      document.getElementById("rBookmarkPromptBtn"),
      isBookmarked(`prompt:${mod.num}`),
      `Chapter 0${mod.num} prompt`
    );
    syncBookmarkButton(
      document.getElementById("rBookmarkTakeawayBtn"),
      isBookmarked(`takeaway:${mod.num}`),
      `Chapter 0${mod.num} takeaway`
    );

    // Thumb-Zone Navigation Bar (< Prev · [✓ Got it / Completed] · Next >)
    const prevModBtn = document.getElementById("rPrevModBtn");
    const gotItBtn = document.getElementById("rGotItBtn");
    const gotItLabel = document.getElementById("rGotItLabel");
    const nextModBtn = document.getElementById("rNextModBtn");
    const nextEdgeLabel = document.getElementById("rNextEdgeLabel");
    const isDone = doneSet.has(mod.num);

    if (prevModBtn) prevModBtn.disabled = mod.num === 1;
    if (gotItBtn) {
      gotItBtn.classList.toggle("is-done", isDone);
      gotItBtn.setAttribute("aria-pressed", isDone ? "true" : "false");
    }
    if (gotItLabel) {
      gotItLabel.textContent = isDone ? "Completed" : "Got it";
    }
    // The end action finishes the chapter once (see the click handler); skipping ahead leaves completion alone.
    if (nextEdgeLabel) {
      nextEdgeLabel.textContent = isDone ? (mod.num < TOTAL_MODS ? "Next" : "Compass") : "Finish";
    }
    if (nextModBtn) {
      const target = mod.num < TOTAL_MODS ? `Chapter 0${mod.num + 1}` : "My Compass";
      nextModBtn.setAttribute("aria-label", isDone ? `Next: ${target}` : `Finish chapter and continue to ${target}`);
    }
  }

  // --------------------------------------------------------------------------
  // SCREEN 05 — MY COMPASS & PRINTABLE CLARITY SHEET PDF
  // --------------------------------------------------------------------------
  function renderCompass() {
    const doneSet = getCompletedSet();
    const trackLabel = state.track === "women" ? "YOUNG WOMAN TRACK" : "YOUNG MAN TRACK";

    document.getElementById("cTrackBadge").textContent = trackLabel;
    document.getElementById("cProgressBadge").textContent = `${doneSet.size} / ${TOTAL_MODS} COMPLETE`;
    // The epilogue appears only after all nine chapters are finished; before that, a neutral welcome.
    document.getElementById("cEpilogueIntro").textContent = doneSet.size >= TOTAL_MODS
      ? COURSE.epilogueIntro
      : "Your Compass fills in as you finish each chapter. Read at your own pace, and come back to any chapter whenever you like.";

    const cs = COURSE.claritySheet;
    if (cs) {
      const titleEl = document.getElementById("cClarityTitle");
      const subEl = document.getElementById("cClaritySubtitle");
      const aHead = document.getElementById("cAnchorsHead");
      const aList = document.getElementById("cAnchorsList");
      const gHead = document.getElementById("cGroundHead");
      const gIntro = document.getElementById("cGroundIntro");
      const gList = document.getElementById("cGroundCheckList");

      if (titleEl) titleEl.textContent = cs.title;
      if (subEl) subEl.textContent = cs.subtitle;
      if (aHead) aHead.textContent = cs.anchorsTitle;
      if (aList) {
        aList.innerHTML = cs.anchors.map((a) => `
          <li class="clarity-anchor-item">
            <span class="clarity-anchor-num mono">${escapeHtml(a.num)}</span>
            <div class="clarity-anchor-copy">
              <div class="clarity-anchor-head">${escapeHtml(a.head)}</div>
              <p class="clarity-anchor-body">${escapeHtml(a.body)}</p>
            </div>
          </li>
        `).join("");
      }
      if (gHead) gHead.textContent = "03 · WHEN YOU’RE STUCK ON DATE 4 — OR ENGAGED";
      if (gIntro) gIntro.textContent = cs.groundCheckIntro;
      if (gList) {
        gList.innerHTML = cs.groundCheck.map((item, idx) => `
          <div class="clarity-ground-item">
            <div class="clarity-ground-q"><span class="mono clarity-ground-idx">0${idx + 1}.</span> ${escapeHtml(item.q)}</div>
            <p class="clarity-ground-a">${escapeHtml(item.a)}</p>
          </div>
        `).join("");
      }
    }

    // 2. Saved Highlights (Bookmarked Concept Breakdowns, Takeaways, Spectrum & Real Situations)
    const savedBlock = document.getElementById("cSavedBlock");
    const savedHost = document.getElementById("cSavedList");
    const savedCountBadge = document.getElementById("cSavedCountBadge");
    const bookmarks = getBookmarks();
    if (savedCountBadge) savedCountBadge.textContent = `${bookmarks.length} SAVED`;
    if (savedBlock) savedBlock.classList.toggle("is-empty", bookmarks.length === 0);
    if (savedHost) {
      if (bookmarks.length === 0) {
        savedHost.innerHTML = `
          <div class="compass-saved-empty">
            Nothing pinned yet — and your Clarity Sheet already stands complete on its own. Tap the bookmark icon on any Concept Breakdown, One Line to Keep, or Real Situation Q&amp;A to add it here.
          </div>
        `;
      } else {
        const typeLabelMap = {
          decode: "CONCEPT BREAKDOWN",
          takeaway: "ONE LINE TO KEEP",
          prompt: "CHAPTER PROMPT",
          spectrum: "MIND VS. HEART",
          situation: "REAL SITUATION",
        };
        savedHost.innerHTML = bookmarks.map((b) => {
          const typeLabel = typeLabelMap[b.type] || "HIGHLIGHT";
          const isSit = b.type === "situation";
          const sectionKey = b.type === "prompt" ? "reflection" : (b.type === "decode" ? "decode" : "takeaway");
          const rowsHtml = Array.isArray(b.rows) && b.rows.length > 0
            ? `<div class="compass-saved-rows">${b.rows.map((r) => `<div class="compass-saved-row"><strong>${escapeHtml(r.term)}:</strong> ${escapeHtml(r.meaning)}</div>`).join("")}</div>`
            : `<p class="compass-saved-text">${escapeHtml(b.text || "")}</p>`;
          const jumpBtn = isSit
            ? `<button type="button" class="compass-jump-btn mono" data-goto="6">OPEN Q&amp;A →</button>`
            : `<button type="button" class="compass-jump-btn mono" data-jump-bookmark="${b.modNum}:${sectionKey}">OPEN CH. 0${b.modNum} →</button>`;
          const tagText = isSit
            ? `REAL SITUATION · CH. 0${b.modNum}`
            : `MOD. 0${b.modNum} · ${typeLabel}`;
          return `
            <div class="compass-saved-card" data-saved-id="${escapeHtml(b.id)}">
              <div class="compass-saved-head mono">
                <span class="compass-saved-tag">${tagText}</span>
                <div class="compass-saved-actions no-print">
                  ${jumpBtn}
                  <button type="button" class="compass-remove-btn mono" data-remove-bookmark="${escapeHtml(b.id)}" aria-label="Remove ${escapeHtml(b.title)} from Saved Highlights">REMOVE ✕</button>
                </div>
              </div>
              <div class="compass-saved-title">${escapeHtml(b.title)}</div>
              ${b.subtitle ? `<p class="compass-saved-sub">${escapeHtml(b.subtitle)}</p>` : ""}
              ${rowsHtml}
            </div>
          `;
        }).join("");
      }
    }

    // 4. Gut-Check Shifts (omitted cleanly in print if none logged!)
    const shiftsBlock = document.getElementById("cShiftsBlock");
    const shiftsHost = document.getElementById("cShiftsList");
    if (shiftsHost) {
      const logged = MODULES.filter((m) => {
        return (
          safeRead(`${STORAGE.gutBeforePrefix}${m.num}_${state.track}`) !== null ||
          safeRead(`${STORAGE.gutAfterPrefix}${m.num}_${state.track}`) !== null
        );
      });
      if (shiftsBlock) shiftsBlock.classList.toggle("is-empty", logged.length === 0);
      const showMods = logged.length > 0 ? logged : [MODULES[0], MODULES[3], MODULES[4], MODULES[7], MODULES[8]];

      shiftsHost.innerHTML = showMods.map((m) => {
        const bRaw = safeRead(`${STORAGE.gutBeforePrefix}${m.num}_${state.track}`);
        const aRaw = safeRead(`${STORAGE.gutAfterPrefix}${m.num}_${state.track}`);
        // Only compute a change when both entries exist for this chapter and track.
        const bVal = bRaw !== null ? Number(bRaw) : null;
        const aVal = aRaw !== null ? Number(aRaw) : null;
        let deltaTxt;
        if (bVal === null && aVal === null) deltaTxt = "NOT LOGGED YET";
        else if (bVal === null) deltaTxt = `NOW ${aVal}%`;
        else if (aVal === null) deltaTxt = `BEFORE ${bVal}%`;
        else {
          const delta = aVal - bVal;
          deltaTxt = `BEFORE ${bVal}% → NOW ${aVal}% (${delta >= 0 ? "+" : ""}${delta})`;
        }

        return `
          <div class="shift-row">
            <div class="shift-row-top">
              <span>0${m.num}. ${escapeHtml(m.gutCheck.shortTitle)}</span>
              <span class="mono">${deltaTxt}</span>
            </div>
            <div class="shift-bar-track" aria-hidden="true">
              ${bVal !== null ? `<span class="shift-dot-before" style="left:${bVal}%" title="Before: ${bVal}%"></span>` : ""}
              ${aVal !== null ? `<span class="shift-dot-after" style="left:${aVal}%" title="Now: ${aVal}%"></span>` : ""}
            </div>
            <div class="shift-poles-mini mono">
              <span>${escapeHtml(m.gutCheck.leftLabel)}</span>
              <span>${escapeHtml(m.gutCheck.rightLabel)}</span>
            </div>
          </div>
        `;
      }).join("");
    }

    // 5. Reflections across all 9 chapters (omitted cleanly in print if none written!)
    const refBlock = document.getElementById("cReflectionsBlock");
    const refHost = document.getElementById("cReflectionsList");
    if (refHost) {
      let anyWritten = false;
      refHost.innerHTML = MODULES.map((m) => {
        const prompt = m.track[state.track].reflect;
        const answer = (safeRead(`${STORAGE.reflectPrefix}${m.num}_${state.track}`) || "").trim();
        if (answer) anyWritten = true;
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
      if (refBlock) refBlock.classList.toggle("is-empty", !anyWritten);
    }

    // 6. Four Next Steps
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
      foot.textContent = `${COURSE.notAPsak} · buildingforever.org`;
    }
  }

  function buildCompassExportText() {
    const doneSet = getCompletedSet();
    const trackLabel = state.track === "women" ? "Young Woman Track" : "Young Man Track";
    const cs = COURSE.claritySheet;
    const lines = [
      "BUILDING FOREVER — CLARITY SHEET",
      `${trackLabel} · ${doneSet.size} / ${TOTAL_MODS} Chapters Complete`,
      "==================================================",
      "",
    ];

    if (cs) {
      lines.push(cs.anchorsTitle);
      cs.anchors.forEach((a) => {
        lines.push(`${a.num}. ${a.head}`);
        lines.push(`   ${a.body}`);
      });
      lines.push("");
    }

    const bookmarks = getBookmarks();
    if (bookmarks.length > 0) {
      lines.push(`SAVED HIGHLIGHTS (${bookmarks.length})`);
      bookmarks.forEach((b) => {
        lines.push(`- [Ch. 0${b.modNum}] ${b.title}`);
        if (Array.isArray(b.rows) && b.rows.length > 0) {
          b.rows.forEach((r) => lines.push(`  • ${r.term}: ${r.meaning}`));
        } else if (b.text) {
          lines.push(`  ${b.text}`);
        }
      });
      lines.push("");
    }

    if (cs) {
      lines.push("WHEN YOU'RE STUCK ON DATE 4 — OR ENGAGED");
      cs.groundCheck.forEach((item, idx) => {
        lines.push(`0${idx + 1}. ${item.q}`);
        lines.push(`   ${item.a}`);
      });
      lines.push("");
    }

    const written = MODULES.map((m) => ({
      m,
      answer: (safeRead(`${STORAGE.reflectPrefix}${m.num}_${state.track}`) || "").trim(),
    })).filter((x) => x.answer);
    if (written.length > 0) {
      lines.push("MY WRITTEN NOTES");
      written.forEach(({ m, answer }) => {
        lines.push(`- Ch. 0${m.num} (${m.short}): ${answer}`);
      });
      lines.push("");
    }

    lines.push("--------------------------------------------------");
    lines.push(`${COURSE.notAPsak} · buildingforever.org`);
    return lines.join("\n");
  }

  // --------------------------------------------------------------------------
  // SCREEN 06 — SEARCHABLE "REAL SITUATIONS" Q&A LIBRARY (36 VETTED SCENARIOS)
  // --------------------------------------------------------------------------
  function renderSituations() {
    const stages = COURSE.situationStages || [];
    const allItems = COURSE.realSituations || [];
    const tabsHost = document.getElementById("sitStageTabs");
    const listHost = document.getElementById("sitList");
    const emptyEl = document.getElementById("sitEmpty");
    const countEl = document.getElementById("sitResultCount");
    const clearBtn = document.getElementById("sitClearBtn");
    const searchInput = document.getElementById("sitSearchInput");

    if (searchInput && searchInput.value !== state.sitQuery) {
      searchInput.value = state.sitQuery;
    }
    if (clearBtn) {
      clearBtn.hidden = !state.sitQuery.trim();
    }

    if (tabsHost) {
      tabsHost.innerHTML = stages.map((st) => {
        const active = st.id === state.sitStage;
        return `
          <button
            type="button"
            class="sit-stage-tab mono ${active ? "is-active" : ""}"
            data-sit-stage="${escapeHtml(st.id)}"
            role="tab"
            aria-selected="${active ? "true" : "false"}"
          >${escapeHtml(st.label)}</button>
        `;
      }).join("");
    }

    const q = state.sitQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    let filtered = allItems.filter((item) => {
      if (state.sitStage !== "all" && item.stage !== state.sitStage) return false;
      if (tokens.length === 0) return true;
      const haystack = [
        item.question,
        item.stageLabel,
        item.sourceNote || "",
        (item.tags || []).join(" "),
        (item.answer || []).join(" "),
      ].join(" ").toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });

    // Surface Benji's flagship scenario first when visible!
    filtered = filtered.slice().sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));

    if (countEl) {
      countEl.textContent = q
        ? `${filtered.length} MATCH${filtered.length === 1 ? "" : "ES"} FOR “${state.sitQuery.trim().toUpperCase()}”`
        : `${filtered.length} SITUATION${filtered.length === 1 ? "" : "S"}`;
    }

    if (emptyEl) emptyEl.hidden = filtered.length > 0;
    if (!listHost) return;

    if (filtered.length === 0) {
      listHost.innerHTML = "";
      return;
    }


    listHost.innerHTML = filtered.map((item) => {
      const isOpen = state.sitOpenIds.has(item.id);
      const saved = isBookmarked(item.id);
      return `
        <article class="sit-item ${isOpen ? "is-open" : ""} ${item.featured ? "is-featured" : ""}" data-sit-id="${escapeHtml(item.id)}">
          <button
            type="button"
            class="sit-item-trigger"
            data-sit-toggle="${escapeHtml(item.id)}"
            aria-expanded="${isOpen ? "true" : "false"}"
          >
            <span class="sit-item-head">
              <span class="mono sit-item-meta">
                ${item.featured ? '<span class="sit-featured-mark">MOST ASKED · </span>' : ""}${escapeHtml(item.stageLabel.toUpperCase())} · CH. 0${item.moduleNum}
              </span>
              <span class="sit-item-q">${escapeHtml(item.question)}</span>
            </span>
            <span class="sit-item-plus mono" aria-hidden="true">${isOpen ? "−" : "+"}</span>
          </button>
          <div class="sit-item-body" ${isOpen ? "" : "hidden"}>
            <div class="sit-answer-prose">
              ${item.answer.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
            </div>
            <div class="sit-item-foot">
              <span class="mono sit-source-note">${escapeHtml(item.sourceNote || `Ch. 0${item.moduleNum}`)}</span>
              <div class="sit-item-actions">
                <button
                  type="button"
                  class="sit-pin-btn mono ${saved ? "is-saved" : ""}"
                  data-bookmark-sit="${escapeHtml(item.id)}"
                  aria-pressed="${saved ? "true" : "false"}"
                >${saved ? "Saved ✓" : "Save to Clarity Sheet"}</button>
                <button
                  type="button"
                  class="sit-chapter-btn mono"
                  data-mod-open="${item.moduleNum}"
                >Read Ch. 0${item.moduleNum} →</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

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

      // Jump back from Saved Highlights in My Compass to that chapter & section
      const jumpBmBtn = e.target.closest("[data-jump-bookmark]");
      if (jumpBmBtn) {
        const [modStr, sec] = jumpBmBtn.dataset.jumpBookmark.split(":");
        openModule(Number(modStr), sec || "top");
        return;
      }

      // Remove a Saved Highlight from My Compass
      const removeBmBtn = e.target.closest("[data-remove-bookmark]");
      if (removeBmBtn) {
        if (removeBookmarkById(removeBmBtn.dataset.removeBookmark)) {
          renderCompass();
        }
        return;
      }

      // 1-Tap Bookmark on Mind-vs-Heart Spectrum Card (M8)
      const bmSpecBtn = e.target.closest("[data-bookmark-spectrum]");
      if (bmSpecBtn) {
        const modNum = Number(bmSpecBtn.dataset.bookmarkSpectrum);
        const mod = MODULES[modNum - 1];
        if (mod && mod.spectrum) {
          const sp = mod.spectrum;
          const res = toggleBookmark({
            id: sp.id,
            type: "spectrum",
            modNum: mod.num,
            modShort: mod.short,
            title: sp.title,
            subtitle: "Meshichas halev is a range, not an on/off switch.",
            rows: sp.cases.map((c) => ({ term: c.label.replace(/^\d+\s*·\s*/, ""), meaning: c.read })),
          });
          if (res.ok) {
            syncBookmarkButton(bmSpecBtn, res.saved, sp.title);
          }
        }
        return;
      }

      // Real Situations: stage filter tab
      const sitStageBtn = e.target.closest("[data-sit-stage]");
      if (sitStageBtn) {
        state.sitStage = sitStageBtn.dataset.sitStage;
        renderSituations();
        return;
      }

      // Real Situations: expand/collapse card
      const sitToggleBtn = e.target.closest("[data-sit-toggle]");
      if (sitToggleBtn) {
        const id = sitToggleBtn.dataset.sitToggle;
        if (state.sitOpenIds.has(id)) {
          state.sitOpenIds.delete(id);
        } else {
          state.sitOpenIds.add(id);
        }
        renderSituations();
        return;
      }

      // Real Situations: save to Clarity Sheet
      const bmSitBtn = e.target.closest("[data-bookmark-sit]");
      if (bmSitBtn) {
        const id = bmSitBtn.dataset.bookmarkSit;
        const item = (COURSE.realSituations || []).find((x) => x.id === id);
        if (item) {
          const res = toggleBookmark({
            id: item.id,
            type: "situation",
            modNum: item.moduleNum,
            modShort: item.stageLabel,
            title: item.question,
            subtitle: item.sourceNote || "",
            text: item.answer.join(" "),
          }, "sitBookmarkErrorBanner");
          if (res.ok) {
            renderSituations();
          }
        }
        return;
      }

      // Real Situations: suggested search pill
      const sitSuggestBtn = e.target.closest("[data-sit-term]");
      if (sitSuggestBtn) {
        state.sitStage = "all";
        state.sitQuery = sitSuggestBtn.dataset.sitTerm || "";
        renderSituations();
        return;
      }

      // 1-Tap Bookmark on Concept Breakdown ("Decode") Card
      const bmDecodeBtn = e.target.closest("[data-bookmark-decode]");
      if (bmDecodeBtn) {
        const modNum = Number(bmDecodeBtn.dataset.bookmarkDecode);
        const mod = MODULES[modNum - 1];
        if (mod && mod.decode) {
          const dec = mod.decode;
          const res = toggleBookmark({
            id: dec.id,
            type: "decode",
            modNum: mod.num,
            modShort: mod.short,
            title: dec.title,
            subtitle: dec.subtitle,
            rows: dec.rows,
          });
          syncBookmarkButton(bmDecodeBtn, res.saved, dec.title);
        }
        return;
      }

      // Jump from top dash Saved pill straight to Saved Highlights inside My Compass
      if (e.target.closest("#rDashSavedBtn")) {
        state.lastSection = "top";
        safeWrite(STORAGE.section, "top");
        goToScreen(5, true, false);
        requestAnimationFrame(() => {
          const savedBlk = document.getElementById("cSavedBlock");
          if (savedBlk) savedBlk.scrollIntoView({ behavior: "instant", block: "start" });
        });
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

    // 1-Tap Bookmark: Chapter Reflection / Conversation Prompt
    document.getElementById("rBookmarkPromptBtn")?.addEventListener("click", (e) => {
      const mod = MODULES[state.readMod - 1];
      if (!mod) return;
      const trackBit = mod.track[state.track];
      const res = toggleBookmark({
        id: `prompt:${mod.num}`,
        type: "prompt",
        modNum: mod.num,
        modShort: mod.short,
        title: `Ch. 0${mod.num} Prompt — ${mod.short}`,
        text: trackBit.reflect,
      });
      syncBookmarkButton(e.currentTarget, res.saved, `Chapter 0${mod.num} prompt`);
    });

    // 1-Tap Bookmark: Key Takeaway ("One Line to Keep")
    document.getElementById("rBookmarkTakeawayBtn")?.addEventListener("click", (e) => {
      const mod = MODULES[state.readMod - 1];
      if (!mod) return;
      const res = toggleBookmark({
        id: `takeaway:${mod.num}`,
        type: "takeaway",
        modNum: mod.num,
        modShort: mod.short,
        title: `One Line to Keep — ${mod.short}`,
        text: mod.takeaway,
      });
      syncBookmarkButton(e.currentTarget, res.saved, `Chapter 0${mod.num} takeaway`);
    });

    // Thumb-Zone Module Navigation Bar (< Prev · [✓ Got it / Completed] · Next >)
    document.getElementById("rPrevModBtn")?.addEventListener("click", () => {
      if (state.readMod > 1) openModule(state.readMod - 1, "top");
    });

    document.getElementById("rGotItBtn")?.addEventListener("click", () => {
      const nowDone = toggleModuleComplete(state.readMod);
      const doneSet = getCompletedSet();
      const mod = MODULES[state.readMod - 1];
      const gotItBtn = document.getElementById("rGotItBtn");
      const gotItLabel = document.getElementById("rGotItLabel");
      const donePill = document.getElementById("rDonePill");
      if (gotItBtn) {
        gotItBtn.classList.toggle("is-done", nowDone);
        gotItBtn.setAttribute("aria-pressed", nowDone ? "true" : "false");
      }
      if (gotItLabel) gotItLabel.textContent = nowDone ? "Completed" : "Got it";
      if (donePill) donePill.hidden = !nowDone;
      if (mod) renderProgressDashes(mod, doneSet);
      renderChapterStrip();
    });

    document.getElementById("rNextModBtn")?.addEventListener("click", () => {
      // Finishing a chapter marks it once; a chapter already marked complete is not changed.
      if (!getCompletedSet().has(state.readMod)) markModuleComplete(state.readMod);
      if (state.readMod < TOTAL_MODS) {
        openModule(state.readMod + 1, "top");
      } else {
        state.lastSection = "top";
        safeWrite(STORAGE.section, "top");
        goToScreen(5);
      }
    });

    // Compass Print & Copy Summary Buttons
    document.getElementById("cPrintBtn")?.addEventListener("click", () => {
      window.print();
    });

    document.getElementById("cCopyBtn")?.addEventListener("click", async () => {
      const labelEl = document.getElementById("cCopyLabel");
      const text = buildCompassExportText();
      let copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) {
        copied = false;
      }
      if (!copied) {
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand("copy");
          document.body.removeChild(ta);
        } catch (_) {
          copied = false;
        }
      }
      if (labelEl) {
        labelEl.textContent = copied ? "Copied Summary ✓" : "Copy Unavailable — Use Print/PDF";
        window.setTimeout(() => {
          labelEl.textContent = "Copy Full Summary";
        }, 2600);
      }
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

    // Real Situations live search & quick jump
    const sitInput = document.getElementById("sitSearchInput");
    if (sitInput) {
      sitInput.addEventListener("input", () => {
        state.sitQuery = sitInput.value;
        renderSituations();
      });
    }
    document.getElementById("sitClearBtn")?.addEventListener("click", () => {
      state.sitQuery = "";
      renderSituations();
      if (sitInput) sitInput.focus();
    });
    document.getElementById("sitQuickColdFeet")?.addEventListener("click", () => {
      state.sitStage = "engaged";
      state.sitQuery = "cold feet";
      state.sitOpenIds.add("sit-24");
      renderSituations();
    });

    // Honor URL hash (#s1..#s6 or #situations) OR restore directly to exact Track + Module + Reflection
    const rawHash = window.location.hash || "";
    const hashMatch = rawHash.match(/^#s([1-6])$/);
    let initialScreen = rawHash === "#situations" ? 6 : (hashMatch ? Number(hashMatch[1]) : 1);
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
