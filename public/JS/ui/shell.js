export function initRsfCartographyModal() {
  const trigger = document.getElementById("rsf-cartography-toggle");
  const modal = document.getElementById("rsf-cartography-modal");
  const closeButton = document.getElementById("rsf-cartography-close");
  if (!trigger || !modal) return;

  const closeModal = () => {
    modal.hidden = true;
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
  };

  const openModal = () => {
    const utilityMenu = document.getElementById("utility-menu");
    const utilityPanel = document.getElementById("utility-menu-panel");
    const utilityToggle = document.getElementById("utility-menu-toggle");
    utilityMenu?.classList.remove("open");
    if (utilityPanel) utilityPanel.hidden = true;
    utilityToggle?.setAttribute("aria-expanded", "false");

    modal.hidden = false;
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    closeButton?.focus();
  };

  trigger.addEventListener("click", openModal);
  modal.querySelectorAll("[data-close-rsf-cartography]").forEach(button => {
    button.addEventListener("click", closeModal);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });
}

function initPanelScrollProgress() {
  document.querySelectorAll(".panel-scroll-region").forEach(region => {
    const rail = region.querySelector(".panel-scroll-progress");
    const scroller = document.getElementById(rail?.getAttribute("aria-controls"));
    if (!rail || !scroller) return;
    const panel = region.parentElement;
    const maxScroll = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    let frame = 0;

    const update = () => {
      frame = 0;
      const max = maxScroll();
      const progress = max ? Math.max(0, Math.min(1, scroller.scrollTop / max)) : 0;
      rail.hidden = max <= 1 || !panel.classList.contains("expanded");
      rail.style.setProperty("--scroll-progress", String(progress));
      rail.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    };
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const scrollToPointer = event => {
      const rect = rail.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
      scroller.scrollTop = ratio * maxScroll();
      scheduleUpdate();
    };

    rail.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      rail.focus({ preventScroll: true });
      rail.setPointerCapture(event.pointerId);
      scrollToPointer(event);
    });
    rail.addEventListener("pointermove", event => {
      if (rail.hasPointerCapture(event.pointerId)) scrollToPointer(event);
    });
    const releasePointer = event => {
      if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
    };
    rail.addEventListener("pointerup", releasePointer);
    rail.addEventListener("pointercancel", releasePointer);
    rail.addEventListener("keydown", event => {
      const targets = {
        ArrowDown: scroller.scrollTop + 40,
        ArrowUp: scroller.scrollTop - 40,
        PageDown: scroller.scrollTop + scroller.clientHeight,
        PageUp: scroller.scrollTop - scroller.clientHeight,
        Home: 0,
        End: maxScroll()
      };
      if (!(event.key in targets)) return;
      event.preventDefault();
      scroller.scrollTop = targets[event.key];
      scheduleUpdate();
    });
    rail.addEventListener("wheel", event => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : (event.deltaMode === 2 ? scroller.clientHeight : 1);
      scroller.scrollTop += event.deltaY * unit;
      scheduleUpdate();
    }, { passive: false });
    scroller.addEventListener("scroll", scheduleUpdate, { passive: true });
    scroller.addEventListener("load", scheduleUpdate, true);

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(scroller);
    const contentObserver = new MutationObserver(scheduleUpdate);
    contentObserver.observe(scroller, { childList: true, subtree: true, characterData: true });
    contentObserver.observe(panel, { attributes: true, attributeFilter: ["class"] });
    document.fonts?.ready.then(scheduleUpdate);
    scheduleUpdate();
  });
}

export function initHarmonizedShell({
  applyTitleCountryFilter,
  applyTitleAreaFilter,
  applyTitleCalendarInputs,
  openTitleDateInput,
  clearTitleFilters,
  setPanelExpanded,
  setCountryPanelExpanded,
  toggleBottomChart,
  hideBottomChart
}) {
  const titlePanel = document.getElementById("map-title-panel");
  const titleToggle = document.getElementById("map-title-toggle");
  const countrySelect = document.getElementById("title-country-select");
  const areaSelect = document.getElementById("title-area-select");
  const calendarStartButton = document.getElementById("title-calendar-start-button");
  const calendarEndButton = document.getElementById("title-calendar-end-button");
  const calendarStart = document.getElementById("title-calendar-start");
  const calendarEnd = document.getElementById("title-calendar-end");
  const clearBtn = document.getElementById("title-clear-filters");

  const toggleTitle = () => {
    if (!titlePanel || !titleToggle) return;
    titlePanel.classList.toggle("collapsed");
    titleToggle.setAttribute("aria-expanded", titlePanel.classList.contains("collapsed") ? "false" : "true");
  };

  titleToggle?.addEventListener("click", toggleTitle);
  titleToggle?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleTitle();
    }
  });

  countrySelect?.addEventListener("change", () => {
    applyTitleCountryFilter(countrySelect.value);
  });

  areaSelect?.addEventListener("change", () => {
    applyTitleAreaFilter?.(areaSelect.value);
  });

  calendarStartButton?.addEventListener("click", event => {
    event.preventDefault();
    openTitleDateInput?.(calendarStart);
  });
  calendarEndButton?.addEventListener("click", event => {
    event.preventDefault();
    openTitleDateInput?.(calendarEnd);
  });
  calendarStartButton?.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openTitleDateInput?.(calendarStart);
  });
  calendarEndButton?.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openTitleDateInput?.(calendarEnd);
  });
  calendarStart?.addEventListener("change", () => applyTitleCalendarInputs?.());
  calendarEnd?.addEventListener("change", () => applyTitleCalendarInputs?.());

  clearBtn?.addEventListener("click", () => clearTitleFilters({ resetZoom: false }));


  document.getElementById("utility-events-toggle")?.addEventListener("click", () => setPanelExpanded("toggle"));
  document.getElementById("utility-country-toggle")?.addEventListener("click", () => setCountryPanelExpanded("toggle"));
  document.getElementById("utility-chart-toggle")?.addEventListener("click", () => toggleBottomChart?.());
  document.getElementById("close-event-panel")?.addEventListener("click", () => setPanelExpanded(false));
  document.getElementById("close-country-panel")?.addEventListener("click", () => setCountryPanelExpanded(false));
  document.getElementById("close-bottom-chart")?.addEventListener("click", () => hideBottomChart?.());

  initPanelScrollProgress();
  initRsfCartographyModal();
}
