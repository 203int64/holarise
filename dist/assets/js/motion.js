/* Native scrolling, accessible galleries and reading progress. */
(function () {
  "use strict";

  var prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var desktopMq = window.matchMedia("(min-width: 1024px)");
  var isLiteMotion = function () {
    return document.documentElement && document.documentElement.dataset.motion === "lite";
  };

  /* 1. Native CSS Scroll Progress fallback ONLY when animation-timeline: scroll() is unsupported */
  var progressBar = document.getElementById("scroll-progress");
  if (
    progressBar &&
    !prefersReduced &&
    !(window.CSS && CSS.supports && CSS.supports("(animation-timeline: scroll()) and (animation-range: 0% 100%)"))
  ) {
    var progressRafPending = false;
    var updateProgress = function () {
      var scrollable = document.documentElement.scrollHeight - window.innerHeight;
      var pct = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
      progressBar.style.transform = desktopMq.matches ? "scaleY(" + pct + ")" : "scaleX(" + pct + ")";
    };
    window.addEventListener(
      "scroll",
      function () {
        if (progressRafPending) return;
        progressRafPending = true;
        window.requestAnimationFrame(function () {
          progressRafPending = false;
          updateProgress();
        });
      },
      { passive: true }
    );
    updateProgress();
  }

  var motionVersion = document.currentScript ? new URL(document.currentScript.src).search : '';
  var pageMotionAc = null;
  function unmountPageMotion() {
    if (pageMotionAc) {
      pageMotionAc.abort();
      pageMotionAc = null;
    }
  }

  function mountPageMotion() {
    unmountPageMotion();
    pageMotionAc = typeof AbortController !== "undefined" ? new AbortController() : null;
    var signal = pageMotionAc ? pageMotionAc.signal : undefined;
    var timeline = document.querySelector(".journey-events .journey-track");
    if (timeline && signal) {
      import("/assets/js/journey-timeline.js" + motionVersion)
        .then(function (module) { module.mount(timeline, signal); })
        .catch(function () { /* Keep the static list if the module is unavailable. */ });
    }
    var cover = document.querySelector(".front-cover");
    if (cover && signal) {
      var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      var loadFriends = function () {
        if (reduced.matches || signal.aborted) return;
        reduced.removeEventListener("change", loadFriends);
        import("/assets/js/hero-friends.js" + motionVersion)
          .then(function (module) { module.mount(cover, signal); })
          .catch(function () { /* The photo, title and action work independently. */ });
      };
      if (reduced.matches) reduced.addEventListener("change", loadFriends, { signal: signal });
      else loadFriends();
    }
  var storySection = document.querySelector("[data-story-section]");
  var storyStage = document.querySelector("[data-story-stage]");
  var storyTablist = storyStage ? storyStage.querySelector("[data-story-tablist]") : null;
  var storyGlider = storyStage ? storyStage.querySelector("[data-story-glider]") : null;
  var storyTabs = storyStage ? Array.prototype.slice.call(storyStage.querySelectorAll("[data-story-tab]")) : [];
  var storyPanels = storyStage ? Array.prototype.slice.call(storyStage.querySelectorAll("[data-story-panel]")) : [];
  var storySlides = storyStage ? Array.prototype.slice.call(storyStage.querySelectorAll("[data-story-slide]")) : [];
  var odometerDrum = storyStage ? storyStage.querySelector("[data-odometer-drum]") : null;
  var activeStoryIndex = 0;

  function setStoryStep(index, force) {
    if (!storyPanels.length) return;
    var clamped = Math.max(0, Math.min(index, storyPanels.length - 1));
    if (!force && storyStage.classList.contains("is-enhanced") && clamped === activeStoryIndex) return;
    var prevIdx = activeStoryIndex;

    if (storyTablist) {
      storyTablist.style.setProperty("--active-idx", String(clamped));
    }
    if (storyGlider) {
      storyGlider.style.setProperty("--active-idx", String(clamped));
    }
    if (odometerDrum) {
      var stepPct = (clamped * 100) / storyPanels.length;
      odometerDrum.style.transform = "translateY(-" + stepPct.toFixed(4) + "%)";
    }

    var activeTab = storyTabs[clamped];
    var pillarKey = (activeTab && activeTab.getAttribute("data-pillar")) || "holaheart";
    if (storySection) {
      storySection.setAttribute("data-pillar", pillarKey);
    }
    if (storyStage) {
      storyStage.setAttribute("data-pillar", pillarKey);
    }

    activeStoryIndex = clamped;

    storyTabs.forEach(function (tab, i) {
      var on = i === clamped;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
      tab.setAttribute("tabindex", on ? "0" : "-1");
    });

    storyPanels.forEach(function (panel, i) {
      var on = i === clamped;
      panel.classList.toggle("is-active", on);
      panel.setAttribute("aria-hidden", String(!on));
    });

    storySlides.forEach(function (slide) {
      var slideIdx = parseInt(slide.getAttribute("data-story-slide"), 10);
      var isActiveSlide = slideIdx === clamped;
      var wasActive = slideIdx === prevIdx && prevIdx !== clamped;
      slide.classList.toggle("is-active", isActiveSlide);
      slide.classList.toggle("is-prev", wasActive);
      slide.setAttribute("tabindex", isActiveSlide ? "0" : "-1");

    });
  }

  if (storyStage && storyPanels.length) {
    setStoryStep(0, true);
    storyStage.classList.add("is-enhanced");

    storyTabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () {
        setStoryStep(idx, false);
      }, { signal: signal });
      tab.addEventListener("keydown", function (e) {
        var nextIdx = null;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % storyTabs.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + storyTabs.length) % storyTabs.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = storyTabs.length - 1;
        if (nextIdx !== null) {
          e.preventDefault();
          setStoryStep(nextIdx, false);
          storyTabs[nextIdx].focus();
        }
      }, { signal: signal });
    });

    /* Touch swipe left/right on storyStage (never blocks vertical page scroll) */
    var touchStartX = 0;
    var touchStartY = 0;
    storyStage.addEventListener(
      "touchstart",
      function (e) {
        if (!e.touches || !e.touches.length) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true, signal: signal }
    );
    storyStage.addEventListener(
      "touchend",
      function (e) {
        if (!e.changedTouches || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          if (dx < 0 && activeStoryIndex < storyPanels.length - 1) {
            setStoryStep(activeStoryIndex + 1, false);
          } else if (dx > 0 && activeStoryIndex > 0) {
            setStoryStep(activeStoryIndex - 1, false);
          }
        }
      },
      { passive: true, signal: signal }
    );

    /* Horizontal two-finger trackpad swipe support */
    var lastWheelSwitch = 0;
    storyStage.addEventListener(
      "wheel",
      function (e) {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4 && Math.abs(e.deltaX) > 22) {
          var now = Date.now();
          if (now - lastWheelSwitch < 480) return;
          if (e.deltaX > 0 && activeStoryIndex < storyPanels.length - 1) {
            lastWheelSwitch = now;
            setStoryStep(activeStoryIndex + 1, false);
          } else if (e.deltaX < 0 && activeStoryIndex > 0) {
            lastWheelSwitch = now;
            setStoryStep(activeStoryIndex - 1, false);
          }
        }
      },
      { passive: true, signal: signal }
    );
  }

  /* 2B. Horizontal Photo Exhibition Sync (Desktop & Mobile native CSS scroll-snap) */
  var hSectionEl = document.querySelector("[data-horizontal-section]");
  var hWrap = document.querySelector(".horizontal-track-wrap");
  var hFillMobile = document.querySelector("[data-exhibition-fill]");
  var hCountMobile = document.querySelector("[data-exhibition-count]");
  var hPrevBtn = document.querySelector("[data-exhibition-prev]");
  var hNextBtn = document.querySelector("[data-exhibition-next]");
  if (hWrap && hFillMobile) {
    var getGalleryCards = function () {
      return Array.prototype.slice.call(hWrap.querySelectorAll(".horizontal-card"));
    };
    var getGalleryStep = function (cards) {
      if (cards.length > 1) {
        var delta = cards[1].offsetLeft - cards[0].offsetLeft;
        if (delta > 0) return delta;
      }
      return cards[0] ? cards[0].getBoundingClientRect().width + 24 : 380;
    };
    var galleryRafPending = false;
    var activeGalleryIdx = 0;
    var updateGalleryProgress = function (overrideIdx) {
      var cards = getGalleryCards();
      var totalGalleryCards = cards.length || 1;
      var maxScroll = Math.max(0, hWrap.scrollWidth - hWrap.clientWidth);
      var step = getGalleryStep(cards);
      var curIdx;
      if (typeof overrideIdx === "number") {
        curIdx = Math.min(totalGalleryCards - 1, Math.max(0, overrideIdx));
      } else if (maxScroll <= 4) {
        curIdx = activeGalleryIdx;
      } else if (hWrap.scrollLeft >= maxScroll - 4) {
        curIdx = totalGalleryCards - 1;
      } else {
        curIdx = Math.min(totalGalleryCards - 1, Math.max(0, Math.round(hWrap.scrollLeft / step)));
      }
      activeGalleryIdx = curIdx;
      var cur = curIdx + 1;
      var pct = Math.max(1 / totalGalleryCards, cur / totalGalleryCards);
      hFillMobile.style.transform = "scaleX(" + pct.toFixed(4) + ")";
      if (hCountMobile) {
        var pCur = cur < 10 ? "0" + cur : String(cur);
        var pTot = totalGalleryCards < 10 ? "0" + totalGalleryCards : String(totalGalleryCards);
        hCountMobile.textContent = pCur + " / " + pTot;
      }
      if (hPrevBtn) hPrevBtn.disabled = curIdx <= 0 && hWrap.scrollLeft <= 4;
      if (hNextBtn) hNextBtn.disabled = curIdx >= totalGalleryCards - 1 || (maxScroll > 4 && hWrap.scrollLeft >= maxScroll - 4);
    };
    hWrap.addEventListener(
      "scroll",
      function () {
        if (galleryRafPending) return;
        galleryRafPending = true;
        window.requestAnimationFrame(function () {
          galleryRafPending = false;
          updateGalleryProgress();
        });
      },
      { passive: true, signal: signal }
    );
    updateGalleryProgress(0);

    var stepGallery = function (dir) {
      var cards = getGalleryCards();
      var totalGalleryCards = cards.length || 1;
      var step = getGalleryStep(cards);
      var nextIdx = Math.max(0, Math.min(totalGalleryCards - 1, activeGalleryIdx + dir));
      var maxScroll = Math.max(0, hWrap.scrollWidth - hWrap.clientWidth);
      var targetLeft = nextIdx >= totalGalleryCards - 1 ? maxScroll : Math.min(maxScroll, nextIdx * step);
      updateGalleryProgress(nextIdx);
      hWrap.scrollTo({ left: targetLeft, behavior: prefersReduced || isLiteMotion() ? "auto" : "smooth" });
    };

    if (hPrevBtn) {
      hPrevBtn.addEventListener("click", function () {
        stepGallery(-1);
      }, { signal: signal });
    }
    if (hNextBtn) {
      hNextBtn.addEventListener("click", function () {
        stepGallery(1);
      }, { signal: signal });
    }
  }

  /* 2C. Desktop Orbital Reading Progress + Back-to-Top Ring */
  var orbitalBtn = document.getElementById("orbital-top-btn");
  if (orbitalBtn && desktopMq.matches) {
    var orbitalFill = orbitalBtn.querySelector(".orbital-ring-fill");
    var circumference = 2 * Math.PI * 19;
    if (orbitalFill) {
      orbitalFill.style.strokeDasharray = circumference.toFixed(2);
      orbitalFill.style.strokeDashoffset = circumference.toFixed(2);
    }
    var orbitalRafPending = false;
    var syncOrbital = function () {
      var y = window.scrollY || 0;
      var scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var pct = Math.min(1, Math.max(0, y / scrollable));
      orbitalBtn.classList.toggle("is-visible", y > 440);
      if (orbitalFill) {
        orbitalFill.style.strokeDashoffset = (circumference * (1 - pct)).toFixed(2);
      }
    };
    window.addEventListener(
      "scroll",
      function () {
        if (orbitalRafPending) return;
        orbitalRafPending = true;
        window.requestAnimationFrame(function () {
          orbitalRafPending = false;
          syncOrbital();
        });
      },
      { passive: true, signal: signal }
    );
    syncOrbital();

    orbitalBtn.addEventListener(
      "click",
      function () {
        window.scrollTo({ top: 0, behavior: prefersReduced || isLiteMotion() ? "auto" : "smooth" });
      },
      { signal: signal }
    );
  }

  /* 2D. 1-Shot Compositor Editorial Reveal (skipped on lite & reduced-motion; never delays above-fold LCP) */
  if (!prefersReduced && !isLiteMotion() && "IntersectionObserver" in window) {
    var revealNodes = Array.prototype.slice.call(
      document.querySelectorAll(".front-story, .front-programs, .front-archive, .front-partner, .past-journey-card:not(.journey-track *)")
    );
    var vh = window.innerHeight || 800;
    var pendingReveal = [];
    revealNodes.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top > vh * 0.95) {
        el.classList.add("hr-reveal");
        pendingReveal.push(el);
      }
    });
    if (pendingReveal.length) {
      var revealObs = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-in");
            revealObs.unobserve(entry.target);
          });
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.05 }
      );
      pendingReveal.forEach(function (el) {
        revealObs.observe(el);
      });
      if (signal) {
        signal.addEventListener("abort", function () {
          revealObs.disconnect();
        }, { once: true });
      }
    }
  }

  } // end mountPageMotion

  window.__holaMotion = {
    mount: mountPageMotion,
    unmount: unmountPageMotion,
    isLite: isLiteMotion,
  };

  mountPageMotion();
})();
