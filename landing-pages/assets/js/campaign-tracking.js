/*
 * Williams Refrigeration — campaign tracking for product launch landing pages.
 *
 * What it does
 *  1. Loads Google Tag Manager (preferred) or GA4 gtag.js from WR_CONFIG.
 *  2. Reads UTM parameters from the URL, keeps them for the browser session,
 *     and copies them into hidden enquiry-form fields so every lead carries
 *     its product line, campaign and audience segment.
 *  3. Pushes named events to window.dataLayer (and to gtag when GA4 is
 *     loaded directly):
 *       enquiry_click          – any "Enquire" CTA (with cta_location)
 *       product_enquiry_click  – "Enquire about this model" on a product
 *       spec_view              – a specification table opened
 *       contact_click          – phone / email / WhatsApp link
 *       section_view           – key sections scrolled into view (once each)
 *       enquiry_form_start     – first interaction with the form
 *       generate_lead          – enquiry form submitted (GA4 recommended event)
 *     No name, email or phone number is ever sent to analytics.
 *  4. Submits the enquiry to WR_CONFIG.formEndpoint (JSON POST) – e.g. a
 *     GrowSmart ERP / CRM web-to-lead URL. If no endpoint is set, it falls
 *     back to opening a pre-filled email to the sales inbox.
 */
(function () {
  "use strict";

  var CFG = Object.assign({
    productLine: "unknown",
    gtmId: "",
    ga4Id: "",
    formEndpoint: "",
    salesEmail: "sales@williamsrefrigeration.co.in",
    defaultCampaign: "product_launch_nov2026"
  }, window.WR_CONFIG || {});

  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];
  var STORE_KEY = "wr_utm_" + CFG.productLine;

  window.dataLayer = window.dataLayer || [];
  var directGtag = false;

  /* ---------- 1. Analytics loader ---------- */
  function isReal(id, re) { return id && re.test(id) && !/X{4,}/.test(id); }

  if (isReal(CFG.gtmId, /^GTM-[A-Z0-9]+$/)) {
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    var g = document.createElement("script");
    g.async = true;
    g.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(CFG.gtmId);
    document.head.appendChild(g);
  } else if (isReal(CFG.ga4Id, /^G-[A-Z0-9]+$/)) {
    directGtag = true;
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", CFG.ga4Id);
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CFG.ga4Id);
    document.head.appendChild(s);
  }

  /* ---------- 2. UTM capture ---------- */
  function safeGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }

  var params = new URLSearchParams(window.location.search);
  var utm = {};
  var fromUrl = UTM_KEYS.some(function (k) { return params.has(k); });
  if (fromUrl) {
    UTM_KEYS.forEach(function (k) { if (params.get(k)) utm[k] = params.get(k).slice(0, 120); });
    safeSet(STORE_KEY, JSON.stringify(utm));
  } else {
    try { utm = JSON.parse(safeGet(STORE_KEY) || "{}") || {}; } catch (e) { utm = {}; }
  }
  if (!utm.utm_source) utm.utm_source = document.referrer ? "referral" : "direct";

  /* Audience segment comes from the utm_content suffix, e.g. holding_consultants */
  function segmentFromContent(c) {
    if (!c) return "";
    var m = String(c).toLowerCase().match(/(consultants?|architects?|hoteliers?|restaurants?|caterers?|dealers?|hospitals?)$/);
    return m ? m[1].replace(/s$/, "") : "";
  }
  var campaignSegment = segmentFromContent(utm.utm_content);

  function baseParams() {
    return {
      product_line: CFG.productLine,
      campaign: utm.utm_campaign || "",
      source: utm.utm_source || "",
      medium: utm.utm_medium || "",
      content: utm.utm_content || "",
      campaign_segment: campaignSegment
    };
  }

  function track(name, extra) {
    var payload = Object.assign({}, baseParams(), extra || {});
    if (directGtag) {
      window.gtag("event", name, payload);
    } else {
      window.dataLayer.push(Object.assign({ event: name }, payload));
    }
    if (window.WR_DEBUG) console.info("[wr-track]", name, payload);
  }
  window.wrTrack = track;

  /* ---------- 3. Click events ---------- */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("a, button");
    if (!el) return;

    var href = el.getAttribute("href") || "";
    if (/^tel:/.test(href)) track("contact_click", { contact_method: "phone", cta_location: el.dataset.location || "" });
    else if (/^mailto:/.test(href)) track("contact_click", { contact_method: "email", cta_location: el.dataset.location || "" });
    else if (/wa\.me|whatsapp/.test(href)) track("contact_click", { contact_method: "whatsapp", cta_location: el.dataset.location || "" });

    var t = el.dataset.track;
    if (!t) return;
    track(t, {
      cta_location: el.dataset.location || "",
      product_name: el.dataset.product || "",
      link_text: (el.textContent || "").trim().slice(0, 60)
    });

    if (el.dataset.product) preselectProduct(el.dataset.product);
  });

  /* Spec tables (<details data-spec="...">) — fire once when first opened */
  document.querySelectorAll("details[data-spec]").forEach(function (d) {
    var fired = false;
    d.addEventListener("toggle", function () {
      if (d.open && !fired) { fired = true; track("spec_view", { product_name: d.dataset.spec }); }
    });
  });

  /* Section views */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          track("section_view", { section: e.target.dataset.section });
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.4 });
    document.querySelectorAll("[data-section]").forEach(function (s) { io.observe(s); });
  }

  /* ---------- 4. Enquiry form ---------- */
  var form = document.querySelector("form.lead-form");

  function preselectProduct(name) {
    if (!form) return;
    form.querySelectorAll('input[name="products"]').forEach(function (cb) {
      if (cb.value === name) cb.checked = true;
    });
  }

  if (form) {
    // Hidden attribution fields
    var hidden = Object.assign({}, utm, {
      product_line: CFG.productLine,
      landing_page: window.location.origin + window.location.pathname,
      referrer: document.referrer ? new URL(document.referrer).hostname : "",
      campaign_segment: campaignSegment
    });
    Object.keys(hidden).forEach(function (k) {
      var inp = form.querySelector('input[type="hidden"][name="' + k + '"]');
      if (inp) inp.value = hidden[k] || "";
    });

    // Pre-fill audience from the UTM segment if the visitor hasn't chosen one
    var aud = form.querySelector('select[name="audience"]');
    var segMap = { consultant: "Kitchen consultant", architect: "Architect / Interior designer", hotelier: "Hotelier / Hotel F&B", restaurant: "Restaurant / QSR / Café", caterer: "Caterer / Banquet", dealer: "Dealer / Distributor", hospital: "Hospital / Institutional kitchen" };
    if (aud && campaignSegment && segMap[campaignSegment]) aud.value = segMap[campaignSegment];

    var started = false;
    form.addEventListener("focusin", function () {
      if (!started) { started = true; track("enquiry_form_start"); }
    });

    var status = form.querySelector(".form-status");
    function showStatus(kind, msg) {
      if (!status) return;
      status.className = "form-status " + kind;
      status.textContent = msg;
    }

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (form.querySelector(".hp input") && form.querySelector(".hp input").value) return; // bot trap

      var picked = Array.prototype.map.call(form.querySelectorAll('input[name="products"]:checked'), function (c) { return c.value; });
      if (!form.reportValidity()) return;

      var fd = new FormData(form);
      var data = {};
      fd.forEach(function (v, k) {
        if (k === "products" || k === "website") return;
        data[k] = String(v).trim();
      });
      data.products = picked;
      data.submitted_at = new Date().toISOString();

      // Analytics: product + segment only, never personal details
      track("generate_lead", {
        products_of_interest: picked.join(" | ") || "unspecified",
        product_count: picked.length,
        audience_segment: data.audience || "",
        project_stage: data.project_stage || "",
        form_id: form.id || "enquiry"
      });

      var btn = form.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "Sending…"; }

      function done(ok, msg) {
        if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; }
        showStatus(ok ? "ok" : "err", msg);
        if (ok) form.reset();
      }

      if (CFG.formEndpoint) {
        var isAppsScript = /script\.google\.com/i.test(CFG.formEndpoint);
        fetch(CFG.formEndpoint, {
          method: "POST",
          headers: isAppsScript
            ? { "Content-Type": "text/plain;charset=utf-8" }
            : { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(data)
        }).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          done(true, "Thank you — your enquiry has reached our sales team. We will contact you within one working day.");
        }).catch(function () {
          done(false, "We couldn't send the form just now. Please email " + CFG.salesEmail + " or call +91 99011 66768.");
        });
      } else {
        // Fallback: open the visitor's email app with the enquiry pre-filled
        var lines = [
          "Product line: " + CFG.productLine,
          "Products of interest: " + (picked.join(", ") || "-"),
          "Name: " + (data.name || ""),
          "Company: " + (data.company || ""),
          "Designation: " + (data.designation || ""),
          "I am a: " + (data.audience || ""),
          "Phone: " + (data.phone || ""),
          "Email: " + (data.email || ""),
          "City: " + (data.city || ""),
          "Project stage: " + (data.project_stage || ""),
          "Approx. quantity: " + (data.quantity || ""),
          "",
          data.message || "",
          "",
          "— Ref: " + [utm.utm_campaign, utm.utm_content].filter(Boolean).join(" / ")
        ];
        var subject = "Enquiry – " + (form.dataset.subject || CFG.productLine) + (data.company ? " – " + data.company : "");
        window.location.href = "mailto:" + CFG.salesEmail + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(lines.join("\n"));
        done(true, "Your email app has opened with the enquiry filled in — just press Send. Prefer to talk? Call +91 99011 66768.");
      }
    });
  }

  /* ---------- 5. Minimalist UI polish: header shadow & scroll reveal ---------- */
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 12); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion && "IntersectionObserver" in window) {
    var revealTargets = document.querySelectorAll(".section-head, .stats, .grid > *, .duo > *, .product, .callout, .steps > li, .cross-sell, .band");
    revealTargets.forEach(function (el) {
      el.classList.add("wr-reveal");
      var parent = el.parentElement;
      if (parent && (parent.classList.contains("grid") || parent.classList.contains("steps") || parent.classList.contains("duo"))) {
        var idx = Array.prototype.indexOf.call(parent.children, el) % 4;
        if (idx > 0) el.classList.add("wr-d" + idx);
      }
    });

    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          ro.unobserve(e.target);
        }
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });

    revealTargets.forEach(function (el) { ro.observe(el); });
  }
})();
