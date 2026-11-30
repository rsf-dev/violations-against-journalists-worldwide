const TUTORIAL_TOTAL_STEPS = 5;
const TUTORIAL_SEEN_KEY = "rsf_tutorial_seen_2025_v2";

export function createTutorial({
  getLang,
  getEvents,
  getUIStrings,
  resetMapView,
  setPanelExpanded,
  setCountryPanelExpanded,
  clearCountryHighlight,
  updateCountryPanel,
  highlightCountryByName,
  getCountryNameFromEvent,
  clearTutorialFilters
}) {
  let tutorialActive = false;
  let tutorialStep = 0;

  function showTutorialOverlay() {
    const overlay = document.getElementById("tutorial-overlay");
    if (!overlay) return;
    overlay.classList.remove("tutorial-hidden");
    overlay.classList.add("tutorial-visible");
    requestAnimationFrame(positionTutorialFocus);
  }

  function hideTutorialOverlay() {
    const overlay = document.getElementById("tutorial-overlay");
    const focusEl = ensureTutorialFocusEl();
    if (!overlay) return;
    overlay.classList.remove("tutorial-visible", "card-top", "card-bottom", "card-left");
    overlay.classList.add("tutorial-hidden");
    if (focusEl) focusEl.style.opacity = "0";
  }

  function setTutorialContent(title, body, nextLabel, showSkip = true) {
    const titleEl = document.getElementById("tutorial-title");
    const bodyEl = document.getElementById("tutorial-body");
    const nextBtn = document.getElementById("tutorial-next-btn");
    const skipBtn = document.getElementById("tutorial-skip-btn");
    const stepEl = ensureTutorialStepEl();

    if (stepEl) stepEl.textContent = `${tutorialStep} / ${TUTORIAL_TOTAL_STEPS}`;
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.textContent = body;
    if (nextBtn) nextBtn.textContent = nextLabel || "Suivant";

    if (skipBtn) {
      skipBtn.style.display = showSkip ? "inline-block" : "none";
    }
  }

  function markTutorialAsSeen() {
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
    } catch (e) {
      // Ignore storage errors in embedded contexts.
    }
  }

  function hasSeenTutorial() {
    try {
      return localStorage.getItem(TUTORIAL_SEEN_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function ensureTutorialStepEl() {
    let stepEl = document.getElementById("tutorial-step");
    const card = document.querySelector("#tutorial-overlay .tutorial-card");
    if (!stepEl && card) {
      stepEl = document.createElement("p");
      stepEl.id = "tutorial-step";
      stepEl.className = "tutorial-step";
      card.insertBefore(stepEl, card.firstChild);
    }
    return stepEl;
  }

  function ensureTutorialFocusEl() {
    let focusEl = document.getElementById("tutorial-focus");
    const overlay = document.getElementById("tutorial-overlay");
    if (!focusEl && overlay) {
      focusEl = document.createElement("div");
      focusEl.id = "tutorial-focus";
      focusEl.className = "tutorial-focus";
      focusEl.setAttribute("aria-hidden", "true");
      overlay.insertBefore(focusEl, overlay.querySelector(".tutorial-card"));
    }
    return focusEl;
  }

  function setTutorialUtilityMenuOpen(open) {
    const menu = document.getElementById("utility-menu");
    const panel = document.getElementById("utility-menu-panel");
    const toggle = document.getElementById("utility-menu-toggle");
    menu?.classList.toggle("open", !!open);
    if (panel) panel.hidden = !open;
    toggle?.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function expandTutorialTitlePanel() {
    const titlePanel = document.getElementById("map-title-panel");
    const titleToggle = document.getElementById("map-title-toggle");
    titlePanel?.classList.remove("collapsed");
    titleToggle?.setAttribute("aria-expanded", "true");
  }

  function clearTutorialHighlights() {
    document.querySelectorAll(".tutorial-highlight-left, .tutorial-highlight-right")
      .forEach(element => element.classList.remove("tutorial-highlight-left", "tutorial-highlight-right"));
  }

  function getTutorialStepTarget(step) {
    if (step === 1 || step === 2) {
      return document.getElementById("map-title-panel") || document.getElementById("map");
    }
    if (step === 3) {
      return document.getElementById("utility-menu") || document.getElementById("utility-menu-toggle");
    }
    if (step === 4) {
      return document.getElementById("event-panel");
    }
    if (step === 5) {
      return document.getElementById("country-panel");
    }
    return document.getElementById("map");
  }

  function getVisibleTutorialRect(element) {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const right = Math.min(window.innerWidth, rect.right);
    const bottom = Math.min(window.innerHeight, rect.bottom);
    if (right <= left || bottom <= top) return null;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  function positionTutorialFocus() {
    if (!tutorialActive) return;
    const overlay = document.getElementById("tutorial-overlay");
    const focusEl = ensureTutorialFocusEl();
    if (!overlay || !focusEl) return;

    const rect = getVisibleTutorialRect(getTutorialStepTarget(tutorialStep));
    if (!rect) {
      focusEl.style.opacity = "0";
      overlay.classList.remove("card-top", "card-bottom", "card-left");
      return;
    }

    const padding = 8;
    const left = Math.max(8, rect.left - padding);
    const top = Math.max(8, rect.top - padding);
    const right = Math.min(window.innerWidth - 8, rect.right + padding);
    const bottom = Math.min(window.innerHeight - 8, rect.bottom + padding);

    focusEl.style.opacity = "1";
    focusEl.style.left = `${left}px`;
    focusEl.style.top = `${top}px`;
    focusEl.style.width = `${Math.max(0, right - left)}px`;
    focusEl.style.height = `${Math.max(0, bottom - top)}px`;

    overlay.classList.toggle("card-left", window.innerWidth > 760 && rect.left > window.innerWidth * 0.5);
    overlay.classList.toggle("card-top", rect.bottom > window.innerHeight * 0.58);
    overlay.classList.toggle("card-bottom", rect.bottom <= window.innerHeight * 0.58);
  }

  function prepareTutorialStep(step) {
    const leftPanel = document.getElementById("event-panel");
    const rightPanel = document.getElementById("country-panel");

    clearTutorialHighlights();

    if (step === 1 || step === 2) {
      expandTutorialTitlePanel();
      setTutorialUtilityMenuOpen(false);
      setPanelExpanded(false);
      setCountryPanelExpanded(false);
      clearCountryHighlight();
      updateCountryPanel(null);
    }

    if (step === 3) {
      setPanelExpanded(false);
      setCountryPanelExpanded(false);
      setTutorialUtilityMenuOpen(true);
    }

    if (step === 4) {
      setTutorialUtilityMenuOpen(false);
      setCountryPanelExpanded(false);
      setPanelExpanded(true);
      if (leftPanel) leftPanel.classList.add("tutorial-highlight-right");
    }

    if (step === 5) {
      setTutorialUtilityMenuOpen(false);
      setPanelExpanded(false);
      setCountryPanelExpanded(true);
      if (rightPanel) rightPanel.classList.add("tutorial-highlight-right");

      const ev0 = getEvents()[0];
      const country = ev0 ? getCountryNameFromEvent(ev0) : null;
      if (country) {
        updateCountryPanel(country);
        highlightCountryByName(country);
      }
    }
  }

  function startTutorial() {
    tutorialActive = true;
    resetMapView?.();
    goToTutorialStep(1);
  }

  function endTutorial() {
    tutorialActive = false;
    tutorialStep = 0;
    hideTutorialOverlay();
    clearTutorialHighlights();
    setTutorialUtilityMenuOpen(false);
    markTutorialAsSeen();
    clearTutorialFilters?.();
    clearCountryHighlight();
    updateCountryPanel(null);
  }

  function goToTutorialStep(step) {
    tutorialActive = true;
    tutorialStep = Math.max(1, Math.min(TUTORIAL_TOTAL_STEPS, step));

    const lang = getLang();
    const tStrings = getUIStrings()[lang]?.tutorial || getUIStrings().fr.tutorial;
    const t = tStrings[`step${tutorialStep}`];
    if (!t) return;

    prepareTutorialStep(tutorialStep);
    setTutorialContent(t.title, t.body, t.nextLabel, tutorialStep === 1);
    showTutorialOverlay();
  }

  function handleTutorialNext() {
    if (!tutorialActive) return;

    if (tutorialStep < TUTORIAL_TOTAL_STEPS) {
      goToTutorialStep(tutorialStep + 1);
    } else {
      endTutorial();
      resetMapView?.();
    }
  }

  function handleTutorialSkip() {
    endTutorial();
  }

  window.addEventListener("resize", positionTutorialFocus);
  document.addEventListener("scroll", positionTutorialFocus, true);

  return {
    start: startTutorial,
    end: endTutorial,
    next: handleTutorialNext,
    skip: handleTutorialSkip,
    goToStep: goToTutorialStep,
    hasSeen: hasSeenTutorial,
    isActive: () => tutorialActive,
    getStep: () => tutorialStep
  };
}
