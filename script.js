/* ============================================================
   JOLERO MEDIA — script.js
   Vanilla JS only. Everything degrades gracefully with JS off:
   the form falls back to a normal Formspree POST, nav links are
   plain anchors, and content is visible without animations.
   ============================================================ */

(function () {
  "use strict";

  // Signals that JS is live — reveal-on-scroll styles only apply with this class
  document.documentElement.classList.add("js");

  /* ---------- Hero entrance: mark the page loaded ----------
     styles.css keys the hero power-on sequence off html.is-loaded.
     The 1200ms timeout is a safety net registered IMMEDIATELY after
     .js is added — if anything later in this file throws, content is
     never stranded hidden. Adding the class twice is harmless. */

  var markLoaded = function () {
    document.documentElement.classList.add("is-loaded");
  };
  window.setTimeout(markLoaded, 1200); // safety fallback

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      window.setTimeout(markLoaded, 80);
    });
  } else {
    window.setTimeout(markLoaded, 80);
  }

  var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Sticky nav: solid background after leaving the hero top ---------- */

  var nav = document.querySelector(".nav");
  var onScroll = function () {
    nav.classList.toggle("is-scrolled", window.scrollY > 24);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */

  var toggle = document.querySelector(".nav-toggle");
  var menu = document.getElementById("mobile-menu");

  function setMenu(open) {
    // The nav floats above the menu overlay, so tell CSS the hero photo is
    // no longer behind it — otherwise the cream logo sits on a light sheet.
    nav.classList.toggle("is-menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
  }

  toggle.addEventListener("click", function () {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });

  // Close the menu when a link inside it is chosen, or on Escape
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) {
      setMenu(false);
      toggle.focus();
    }
  });

  /* ---------- Back-to-top wordmarks ----------
     href="#" is the no-JS fallback; this handler makes the scroll
     explicit (fragment scrolling is flaky across browsers when the
     header is fixed) and keeps the URL free of stray hashes. */

  document.querySelectorAll('a[href="#"]').forEach(function (link) {
    link.addEventListener("click", function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
      history.replaceState(null, "", window.location.pathname + window.location.search);
    });
  });

  /* ---------- Hero timecode (viewfinder chrome) ---------- */

  var tc = document.getElementById("timecode");
  if (tc && !prefersReducedMotion) {
    var frames = 0;
    var pad = function (n) { return String(n).padStart(2, "0"); };
    setInterval(function () {
      frames = (frames + 1) % (24 * 60 * 60 * 24);
      var f = frames % 24;
      var s = Math.floor(frames / 24) % 60;
      var m = Math.floor(frames / (24 * 60)) % 60;
      var h = Math.floor(frames / (24 * 60 * 60));
      tc.textContent = pad(h) + ":" + pad(m) + ":" + pad(s) + ":" + pad(f);
    }, 1000 / 24);
  }

  /* ---------- Reveal on scroll ---------- */

  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- Inline work videos: play only while on screen ----------
     (No .work-video elements exist yet — this activates automatically
     when a portfolio tile's <img> is swapped for a <video class="work-video">.) */

  var workVideos = document.querySelectorAll(".work-video");
  if (workVideos.length && "IntersectionObserver" in window && !prefersReducedMotion) {
    var videoObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) entry.target.play();
        else entry.target.pause();
      });
    }, { threshold: 0.4 });
    workVideos.forEach(function (v) { videoObserver.observe(v); });
  }

  /* ---------- Hero video: respect reduced motion (phase 2) ---------- */

  var heroVideo = document.querySelector(".hero-media video");
  if (heroVideo && prefersReducedMotion) {
    heroVideo.removeAttribute("autoplay");
    heroVideo.pause();
  }

  /* The still behind the video is there to fill the frame until the video
     paints, and to be the whole picture if it never does (reduced motion,
     a failed load, a browser that won't autoplay). Once the video is
     actually running, fade the still away — left underneath it showed
     through as a frozen frame for the whole loop. */
  if (heroVideo && !prefersReducedMotion) {
    var heroMedia = heroVideo.closest(".hero-media");
    var showVideo = function () { heroMedia.classList.add("is-playing"); };
    if (!heroVideo.paused && heroVideo.currentTime > 0) showVideo();
    heroVideo.addEventListener("playing", showVideo);
    // if it stalls or is paused by the browser, bring the still back
    heroVideo.addEventListener("pause", function () { heroMedia.classList.remove("is-playing"); });
    heroVideo.addEventListener("error", function () { heroMedia.classList.remove("is-playing"); });

    /* Phones can refuse to autoplay (an iPhone in Low Power Mode does,
       even muted). Ask again now, and once more on the first touch or
       scroll, which counts as the visitor's go-ahead. */
    var heroPlay = function () {
      var p = heroVideo.play();
      if (p && p.catch) p.catch(function () {});
    };
    heroPlay();
    ["touchstart", "scroll", "click"].forEach(function (ev) {
      window.addEventListener(ev, function () { if (heroVideo.paused) heroPlay(); }, { once: true, passive: true });
    });
  }

  /* ---------- Featured projects: hover loops ----------
     Each project tile (bar QLVR, whose video always plays) carries a short
     silent loop that plays while the mouse is over it and fades back to
     the still when it leaves. Mouse and trackpad only: phones never load
     them. They start loading as the grid nears the screen, so the first
     hover is instant. */
  var hoverLoops = document.querySelectorAll(".project-tile .tile-hover");
  if (hoverLoops.length && !prefersReducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var warm = function () { hoverLoops.forEach(function (v) { v.preload = "auto"; }); };
    if ("IntersectionObserver" in window) {
      var grid = document.querySelector(".featured-row");
      var warmObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { warm(); warmObserver.disconnect(); }
      }, { rootMargin: "300px 0px" });
      if (grid) warmObserver.observe(grid); else warm();
    } else {
      warm();
    }
    hoverLoops.forEach(function (v) {
      var tile = v.closest(".project-tile");
      tile.addEventListener("mouseenter", function () {
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      });
      v.addEventListener("playing", function () { if (tile.matches(":hover")) tile.classList.add("is-looping"); });
      tile.addEventListener("mouseleave", function () {
        tile.classList.remove("is-looping");
        v.pause();
      });
    });
  }

  /* ---------- Hero parallax ----------
     The backdrop drifts at ~0.18 of scroll speed (the scrim rides with
     it, untouched). One rAF loop, fed by a passive scroll listener;
     skipped entirely for reduced motion, and idle once the hero has
     scrolled out of view. */

  var heroSection = document.querySelector(".hero");
  var heroMedia = document.querySelector(".hero-media");
  if (heroSection && heroMedia && !prefersReducedMotion) {
    var parallaxQueued = false;
    var updateParallax = function () {
      parallaxQueued = false;
      var y = window.scrollY;
      var heroHeight = heroSection.offsetHeight;
      if (y > heroHeight) return; // hero off-screen — do nothing
      var offset = Math.min(y * 0.18, heroHeight);
      heroMedia.style.transform = "translate3d(0, " + offset + "px, 0)";
    };
    window.addEventListener("scroll", function () {
      if (!parallaxQueued) {
        parallaxQueued = true;
        window.requestAnimationFrame(updateParallax);
      }
    }, { passive: true });
    updateParallax();
  }

  /* ---------- Contact form ----------
     Posts to the gallery worker's /enquiry (see the form's action in
     index.html), which emails info@joleromedia.com and keeps a copy. */

  var form = document.getElementById("contact-form");
  var success = document.getElementById("form-success");
  var errorNote = document.getElementById("form-error");
  var submitBtn = document.getElementById("form-submit");

  form.addEventListener("submit", function (e) {
    // Let the browser surface native validation messages first
    if (!form.checkValidity()) {
      e.preventDefault();
      form.reportValidity();
      return;
    }

    e.preventDefault();
    errorNote.hidden = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" }
    })
      .then(function (res) {
        if (!res.ok) throw new Error("Form endpoint returned " + res.status);
        form.hidden = true;
        success.hidden = false;
        success.classList.add("in");
        success.focus();
      })
      .catch(function () {
        errorNote.hidden = false;
        submitBtn.disabled = false;
        submitBtn.textContent = "Send enquiry";
      });
  });
})();

/* ---------- Showreel: big play button over the poster ---------- */
(function () {
  var frame = document.querySelector(".showreel-frame");
  if (!frame) return;
  var video = frame.querySelector("video");
  var btn = frame.querySelector(".showreel-play");
  btn.addEventListener("click", function () {
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
  });
  video.addEventListener("play", function () { frame.classList.add("is-playing"); });
  video.addEventListener("pause", function () { if (!video.seeking) frame.classList.remove("is-playing"); });
  video.addEventListener("ended", function () { frame.classList.remove("is-playing"); });
})();
