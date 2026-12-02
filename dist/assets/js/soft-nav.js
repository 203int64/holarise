/**
 * HolaRise Soft-Navigation App Shell
 * - Intercepts same-language public editorial shell navigations (Home, About, Schedule, Journey, Privacy)
 *   to swap <main id="main-content"> without re-parsing CSS/JS or tearing down persistent shell/dock.
 * - LRU HTML cache (max 6 pages, 45s TTL) + in-flight request deduplication for 0ms repeat tab switches.
 * - touchstart / pointerdown / mouseenter prefetch (bridges iOS Safari where Speculation Rules are unsupported).
 * - Clean lifecycle teardown/remount via window.__holaMotion, window.__holaMain, and window.HolaStoryCard.
 * - Fail-safe fallback to native navigation on any network/parse error or stateful route (/tham-gia/, /su-kien/*).
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!window.history || typeof window.history.pushState !== "function" || typeof window.fetch !== "function") return;
  if (typeof window.DOMParser !== "function") return;

  var CACHE_MAX = 6;
  var CACHE_TTL_MS = 45 * 1000;
  var SHELL_IS_EN =
    (document.documentElement &&
      (document.documentElement.lang === "en" || document.documentElement.getAttribute("data-lang") === "en")) ||
    /^\/en(\/|$)/i.test(window.location.pathname || "");

  var htmlCache = new Map(); // normalizedUrl -> { ts, html }
  var inflight = new Map(); // normalizedUrl -> Promise<string>
  var prefetchedFallback = new Set();
  var scrollMemory = new Map(); // fullUrl -> scrollY
  var navSeq = 0;
  var loadingBar = null;
  var loadingBarTimer = null;
  var gsapLoadPromise = null;
  var prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var supportsSpeculation =
    typeof HTMLScriptElement !== "undefined" &&
    typeof HTMLScriptElement.supports === "function" &&
    HTMLScriptElement.supports("speculationrules");

  function normalizePath(pathname) {
    var p = String(pathname || "/").split("?")[0].split("#")[0];
    if (!p.startsWith("/")) p = "/" + p;
    if (p.length > 1 && !p.endsWith("/") && !/\.[a-z0-9]{2,6}$/i.test(p)) {
      p += "/";
    }
    return p;
  }

  function isSoftNavEligible(url) {
    if (!url || url.origin !== window.location.origin) return false;
    var p = normalizePath(url.pathname);
    if (p.startsWith("/admin") || p.startsWith("/media") || p.startsWith("/api") || p.startsWith("/offline")) {
      return false;
    }
    if (p.startsWith("/tham-gia") || p.startsWith("/en/join") || p.startsWith("/su-kien") || p.startsWith("/en/events") || p.startsWith("/bio") || p.startsWith("/en/bio") || p.startsWith("/tv/")) {
      return false;
    }
    var targetIsEn = p === "/en/" || p.startsWith("/en/");
    if (targetIsEn !== SHELL_IS_EN) return false;

    if (SHELL_IS_EN) {
      return (
        p === "/en/" ||
        p === "/en/about/" ||
        p === "/en/schedule/" ||
        p === "/en/journey/" ||
        p.startsWith("/en/journey/") ||
        p === "/en/privacy/"
      );
    }
    return (
      p === "/" ||
      p === "/gioi-thieu/" ||
      p === "/lich-hoat-dong/" ||
      p === "/hanh-trinh/" ||
      p.startsWith("/hanh-trinh/") ||
      p === "/chinh-sach/"
    );
  }

  function isFallbackPrefetchable(url) {
    if (!url || url.origin !== window.location.origin) return false;
    var p = normalizePath(url.pathname);
    return (
      p === "/tham-gia/" ||
      p === "/en/join/" ||
      p.startsWith("/su-kien/") ||
      p.startsWith("/en/events/")
    );
  }

  function cacheKey(url) {
    return url.origin + normalizePath(url.pathname) + (url.search || "");
  }

  function getCachedHtml(key) {
    var entry = htmlCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      htmlCache.delete(key);
      return null;
    }
    // Refresh LRU order
    htmlCache.delete(key);
    htmlCache.set(key, entry);
    return entry.html;
  }

  function putCachedHtml(key, html) {
    if (htmlCache.has(key)) htmlCache.delete(key);
    htmlCache.set(key, { ts: Date.now(), html: html });
    while (htmlCache.size > CACHE_MAX) {
      var oldest = htmlCache.keys().next().value;
      if (oldest === undefined) break;
      htmlCache.delete(oldest);
    }
  }

  function fetchPageHtml(url) {
    var key = cacheKey(url);
    var cached = getCachedHtml(key);
    if (cached) return Promise.resolve(cached);
    if (inflight.has(key)) return inflight.get(key);

    var req = window
      .fetch(url.href, {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "text/html,application/xhtml+xml" },
      })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        var ct = res.headers.get("Content-Type") || "";
        if (ct.indexOf("text/html") === -1) throw new Error("Non-HTML response");
        return res.text();
      })
      .then(function (html) {
        putCachedHtml(key, html);
        inflight.delete(key);
        return html;
      })
      .catch(function (err) {
        inflight.delete(key);
        throw err;
      });

    inflight.set(key, req);
    return req;
  }

  function ensureLoadingBar() {
    if (loadingBar) return loadingBar;
    loadingBar = document.createElement("div");
    loadingBar.className = "spa-loading-bar";
    loadingBar.setAttribute("aria-hidden", "true");
    document.body.appendChild(loadingBar);
    return loadingBar;
  }

  function startLoadingBar() {
    if (loadingBarTimer) clearTimeout(loadingBarTimer);
    loadingBarTimer = setTimeout(function () {
      var bar = ensureLoadingBar();
      bar.style.transform = "scaleX(0.35)";
      bar.classList.add("is-active");
      window.requestAnimationFrame(function () {
        bar.style.transform = "scaleX(0.78)";
      });
    }, 120);
  }

  function finishLoadingBar() {
    if (loadingBarTimer) {
      clearTimeout(loadingBarTimer);
      loadingBarTimer = null;
    }
    if (!loadingBar) return;
    loadingBar.style.transform = "scaleX(1)";
    setTimeout(function () {
      if (!loadingBar) return;
      loadingBar.classList.remove("is-active");
      loadingBar.style.transform = "scaleX(0)";
    }, 160);
  }

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.defer = true;
      s.onload = resolve;
      s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  function ensureGsapIfNeeded(nextDoc) {
    if (typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined") {
      return Promise.resolve();
    }
    var gsapTag = nextDoc.querySelector('script[src*="/assets/vendor/gsap.min.js"]');
    var stTag = nextDoc.querySelector('script[src*="/assets/vendor/ScrollTrigger.min.js"]');
    if (!gsapTag || !stTag) return Promise.resolve();
    if (!gsapLoadPromise) {
      gsapLoadPromise = loadScriptOnce(gsapTag.getAttribute("src"))
        .then(function () {
          return loadScriptOnce(stTag.getAttribute("src"));
        })
        .catch(function () {
          gsapLoadPromise = null;
        });
    }
    return gsapLoadPromise;
  }

  function syncShellChrome(nextDoc, targetUrl) {
    if (nextDoc.title) document.title = nextDoc.title;
    if (nextDoc.body) document.body.className = nextDoc.body.className;

    var nextDesc = nextDoc.querySelector('meta[name="description"]');
    var curDesc = document.querySelector('meta[name="description"]');
    if (nextDesc && curDesc) curDesc.setAttribute("content", nextDesc.getAttribute("content") || "");

    var nextCanon = nextDoc.querySelector('link[rel="canonical"]');
    var curCanon = document.querySelector('link[rel="canonical"]');
    if (nextCanon && curCanon) curCanon.setAttribute("href", nextCanon.getAttribute("href") || "");

    var nextLang = nextDoc.querySelector(".lang-switch");
    var curLang = document.querySelector(".lang-switch");
    if (nextLang && curLang) {
      curLang.setAttribute("href", nextLang.getAttribute("href") || "/");
      if (nextLang.getAttribute("aria-label")) {
        curLang.setAttribute("aria-label", nextLang.getAttribute("aria-label"));
      }
    }

    var targetPath = normalizePath(targetUrl.pathname);

    document.querySelectorAll(".main-nav a, .mobile-drawer-nav a").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (!href || href.startsWith("#") || href.startsWith("http")) return;
      var linkPath = normalizePath(href);
      var isHome = linkPath === "/" || linkPath === "/en/";
      var active = isHome ? targetPath === linkPath : targetPath === linkPath || targetPath.startsWith(linkPath);
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    var nextDock = nextDoc.querySelector("[data-mobile-dock]");
    if (nextDock && window.__holaMain && typeof window.__holaMain.syncDockActive === "function") {
      var nextActiveIdx = parseInt(nextDock.getAttribute("data-active") || "-1", 10);
      window.__holaMain.syncDockActive(nextActiveIdx);
    }
  }

  function closeOpenOverlays() {
    if (typeof window.__holaRiseCloseDrawer === "function") {
      window.__holaRiseCloseDrawer();
    }
    document.querySelectorAll("dialog[open]").forEach(function (dlg) {
      try {
        dlg.close();
      } catch (_e) {}
    });
  }

  function performSwap(nextDoc, targetUrl, options) {
    var curMain = document.getElementById("main-content");
    var nextMain = nextDoc.getElementById("main-content");
    if (!curMain || !nextMain) {
      window.location.assign(targetUrl.href);
      return;
    }

    closeOpenOverlays();

    if (window.__holaMotion && typeof window.__holaMotion.unmount === "function") {
      window.__holaMotion.unmount();
    }
    if (window.__holaMain && typeof window.__holaMain.unmountPage === "function") {
      window.__holaMain.unmountPage();
    }

    var applyDom = function () {
      curMain.innerHTML = nextMain.innerHTML;
      curMain.className = nextMain.className;
      syncShellChrome(nextDoc, targetUrl);
    };

    var afterSwap = function () {
      if (!options.isPopstate) {
        window.history.pushState({ softNav: true, url: targetUrl.href }, "", targetUrl.href);
      }

      if (options.isPopstate && scrollMemory.has(targetUrl.href)) {
        window.scrollTo(0, scrollMemory.get(targetUrl.href) || 0);
      } else if (targetUrl.hash) {
        var hashTarget = document.getElementById(targetUrl.hash.slice(1));
        if (hashTarget) {
          hashTarget.scrollIntoView({ behavior: "auto" });
        } else {
          window.scrollTo(0, 0);
        }
      } else {
        window.scrollTo(0, 0);
      }

      if (window.__holaMain && typeof window.__holaMain.mountPage === "function") {
        window.__holaMain.mountPage();
      }
      if (window.__holaMotion && typeof window.__holaMotion.mount === "function") {
        window.__holaMotion.mount();
      }
      if (window.HolaStoryCard) {
        if (typeof window.HolaStoryCard.initLiteYoutube === "function") window.HolaStoryCard.initLiteYoutube();
        if (typeof window.HolaStoryCard.initStoryTriggers === "function") window.HolaStoryCard.initStoryTriggers();
      }

      document.dispatchEvent(
        new CustomEvent("holarise:navigate", {
          detail: {
            url: targetUrl.href,
            path: normalizePath(targetUrl.pathname),
            isPopstate: Boolean(options.isPopstate),
          },
        })
      );
    };

    if (!prefersReduced && typeof document.startViewTransition === "function") {
      var vt = null;
      try {
        vt = document.startViewTransition(applyDom);
      } catch (_e) {
        vt = null;
      }
      if (vt && vt.updateCallbackDone && typeof vt.updateCallbackDone.then === "function") {
        vt.updateCallbackDone.then(afterSwap, afterSwap);
        return;
      }
    }

    applyDom();
    afterSwap();
  }

  function navigateTo(url, options) {
    var opts = options || {};
    var seq = ++navSeq;
    scrollMemory.set(window.location.href, window.scrollY || 0);

    var key = cacheKey(url);
    var isHit = Boolean(getCachedHtml(key));
    if (!isHit) startLoadingBar();

    fetchPageHtml(url)
      .then(function (html) {
        if (seq !== navSeq) return;
        var parser = new DOMParser();
        var nextDoc = parser.parseFromString(html, "text/html");
        return ensureGsapIfNeeded(nextDoc).then(function () {
          if (seq !== navSeq) return;
          finishLoadingBar();
          performSwap(nextDoc, url, opts);
        });
      })
      .catch(function () {
        if (seq !== navSeq) return;
        finishLoadingBar();
        window.location.assign(url.href);
      });
  }

  function warmLink(anchor) {
    if (!anchor || !anchor.href) return;
    if (anchor.target && anchor.target !== "_self") return;
    if (anchor.hasAttribute("download") || anchor.getAttribute("rel") === "external") return;

    var url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (_e) {
      return;
    }

    if (url.origin !== window.location.origin) return;
    if (normalizePath(url.pathname) === normalizePath(window.location.pathname) && url.search === window.location.search) {
      return;
    }

    if (isSoftNavEligible(url)) {
      fetchPageHtml(url).catch(function () {});
    } else if (!supportsSpeculation && isFallbackPrefetchable(url)) {
      var key = cacheKey(url);
      if (prefetchedFallback.has(key)) return;
      prefetchedFallback.add(key);
      var link = document.createElement("link");
      link.rel = "prefetch";
      link.as = "document";
      link.href = url.href;
      document.head.appendChild(link);
    }
  }

  // Prefetch on touchstart / pointerdown / mouseenter (instant.page pattern)
  var onWarmIntent = function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (a) warmLink(a);
  };
  document.addEventListener("touchstart", onWarmIntent, { passive: true, capture: true });
  document.addEventListener("pointerdown", onWarmIntent, { passive: true, capture: true });
  document.addEventListener("mouseenter", onWarmIntent, { passive: true, capture: true });

  // Intercept eligible clicks for Soft-Navigation
  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    if (a.target && a.target !== "_self") return;
    if (a.hasAttribute("download") || a.hasAttribute("data-no-soft-nav")) return;

    var rawHref = a.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
      return;
    }

    var url;
    try {
      url = new URL(a.href, window.location.href);
    } catch (_e) {
      return;
    }

    if (!isSoftNavEligible(url)) return;

    // Same page + hash jump: let native anchor scroll handle it
    if (normalizePath(url.pathname) === normalizePath(window.location.pathname) && url.search === window.location.search) {
      if (url.hash) return;
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
      return;
    }

    ev.preventDefault();
    navigateTo(url, { isPopstate: false });
  });

  // Handle browser Back/Forward cleanly
  window.addEventListener("popstate", function () {
    var url;
    try {
      url = new URL(window.location.href);
    } catch (_e) {
      return;
    }
    if (!isSoftNavEligible(url)) {
      window.location.reload();
      return;
    }
    navigateTo(url, { isPopstate: true });
  });

  // Seed initial page into LRU cache after idle so returning to the first tab is 0ms
  var seedCurrent = function () {
    try {
      var curUrl = new URL(window.location.href);
      if (isSoftNavEligible(curUrl)) {
        putCachedHtml(cacheKey(curUrl), "<!DOCTYPE html>\n" + document.documentElement.outerHTML);
      }
    } catch (_e) {}
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(seedCurrent, { timeout: 1500 });
  } else {
    setTimeout(seedCurrent, 600);
  }
})();
