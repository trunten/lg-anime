"use strict";
// Loaded before tv.js. Keep update focus and network requests separate from catalogue navigation.
var komaUpdates = (function () {
  var current = komaRelease.version, id = "org.koma.uj";
  var panel, actions, buttons, index, status, pending, timer, installBridge, launcher;
  var generation = 0, lastCheck = 0, busy = false, manual = false, installed = false;

  function newer(version) {
    var a = version.split("."), b = current.split(".");
    for (var i = 0; i < 3; i++) {
      if (+a[i] !== +b[i]) return +a[i] > +b[i];
    }
    return false;
  }

  function parse(data) {
    var row = data.packages.filter(function (item) { return item.id === id; })[0];
    var m = row.manifest, v = m.version;
    if (m.id !== id || v !== row.version || typeof v !== "string" ||
        !/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/.test(v) ||
        m.ipkUrl !== "https://raw.githubusercontent.com/trunten/lg-anime/main/homebrew/" +
          id + "_" + v + "_all.ipk" ||
        typeof m.ipkHash.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(m.ipkHash.sha256))
      throw Error("Invalid Koma package");
    return m;
  }

  function select(i) {
    if (!buttons.length) return;
    index = Math.min(buttons.length - 1, Math.max(0, i));
    buttons.forEach(function (b, j) { b.className = j === index ? "sel" : ""; });
  }
  function button(label, fn) {
    var i = buttons.length, b = el("button", actions, label);
    buttons.push(b);
    b.onmousemove = function () { select(i); };
    b.onclick = function () { if (!busy) fn(); };
    select(index);
  }
  function close() {
    if (manual) generation++;
    if (busy) return;
    manual = false;
    if (panel) document.body.removeChild(panel);
    panel = null;
  }
  function show(title, notes, message) {
    if (!panel) {
      panel = el("div", document.body);
      panel.id = "updates";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
    }
    panel.innerHTML = "";
    buttons = [];
    index = 0;
    var card = el("section", panel);
    el("small", card, "KOMA TV    /    Installed v" + current);
    el("h1", card, title);
    if (Array.isArray(notes)) {
      var list = el("ul", card);
      notes.slice(0, 4).forEach(function (n) {
        if (typeof n === "string") el("li", list, n.slice(0, 115).replace(/\s+/g, " "));
      });
    }
    status = el("p", card, message);
    status.setAttribute("aria-live", "polite");
    actions = el("div", card);
  }

  function openChannel() {
    var target = status;
    function instructions() {
      target.textContent = "Open Homebrew Channel from Home, then choose Koma TV and Update.";
    }
    try {
      launcher = new window.webOSServiceBridge();
      launcher.onservicecallback = function (s) {
        try { if (!JSON.parse(s).returnValue) instructions(); } catch (e) { instructions(); }
      };
      launcher.call("luna://com.webos.applicationManager/launch",
        JSON.stringify({id: "org.webosbrew.hbchannel"}));
      target.textContent = "Choose Koma TV and Update in Homebrew Channel.";
    } catch (e) { instructions(); }
  }

  function install(m) {
    if (busy || installed || !newer(m.version)) return;
    busy = true;
    show("Updating to v" + m.version, null, "Contacting Homebrew Channel…");
    var bar = el("progress", actions), done = false;
    bar.max = 100;
    function finish(ok, reason) {
      if (done) return;
      done = true;
      busy = false;
      clearTimeout(timer);
      try { if (installBridge) installBridge.cancel(); } catch (ignore) {}
      installBridge = null;
      if (ok) {
        installed = true;
        show("Update installed", null, "Close Koma TV and reopen it to use v" + m.version + ".");
        button("Close app", function () { window.close(); });
      } else {
        record("Update • " + reason);
        show("Check Homebrew Channel", null, reason +
          " Open Homebrew Channel and check Koma TV before trying again.");
        button("Open Homebrew Channel", openChannel);
      }
      button("Back", close);
    }
    function watchdog() {
      clearTimeout(timer);
      timer = setTimeout(function () { finish(false, "Installation status unknown."); }, 60000);
    }
    try {
      installBridge = new window.webOSServiceBridge();
      installBridge.onservicecallback = function (s) {
        if (done) return;
        try {
          var r = JSON.parse(s);
          if (r.returnValue === false || r.errorText || r.errorCode)
            return finish(false, String(r.errorText || "Installation refused.").slice(0, 110));
          if (r.finished === true) return finish(true);
          watchdog();
          status.textContent = String(r.statusText || "Installing…").slice(0, 90);
          if (typeof r.progress === "number") {
            bar.value = Math.max(0, Math.min(100, r.progress));
            status.textContent += " " + Math.floor(bar.value) + "%";
          } else bar.removeAttribute("value");
        } catch (e) { finish(false, "Unexpected installer response."); }
      };
      watchdog();
      installBridge.call("luna://org.webosbrew.hbchannel.service/install", JSON.stringify({
        id: id, ipkUrl: m.ipkUrl, ipkHash: m.ipkHash.sha256, subscribe: true
      }));
    } catch (e) { finish(false, "Direct installation unavailable."); }
  }

  function offer(m) {
    pending = null;
    show("Koma TV v" + m.version + " is available", m.releaseNotes,
      "Homebrew Channel will verify the download. Koma may close during installation.");
    button("Install update", function () { install(m); });
    button("Remind me later", close);
    button("Open Homebrew Channel", openChannel);
    select(1);
  }
  function notify() {
    if (document.activeElement.tagName === "INPUT") return;
    if (pending && !panel && !playing && !document.hidden &&
        (mode === "grid" || mode === "home") && tab < 2) offer(pending);
  }
  function check(requested) {
    if (busy) return;
    if (installed) {
      show("Update installed", null, "Close Koma TV and reopen it to use the new version.");
      button("Back", close);
      return;
    }
    manual = requested;
    pending = null;
    var token = ++generation;
    lastCheck = Date.now();
    if (manual) {
      show("Checking for updates…", null, "Looking for the latest Koma TV release.");
      button("Back", close);
    }
    function result(data) {
      if (token !== generation) return;
      var m;
      try { m = parse(data); } catch (e) {
        record("Update feed unavailable or invalid");
        if (manual) {
          show("Couldn’t check for updates", null, "Try again later or check Homebrew Channel.");
          button("Try again", function () { check(true); });
          button("Open Homebrew Channel", openChannel);
          button("Back", close);
        }
        return;
      }
      if (newer(m.version)) {
        if (manual) offer(m);
        else { pending = m; notify(); }
      } else if (manual) {
        show("You’re up to date", komaRelease.notes, "Installed version   •   "+komaRelease.version);
        button("Back", close);
      }
    }
    // Prefer the TV browser's HTTPS stack. The packaged service has its own CA bundle.
    function fallback() {
      if (token !== generation) return;
      serviceCall({action: "updates"}, function (err, data) { result(err ? null : data); });
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", "https://trunten.github.io/lg-anime/apps.json", true);
      xhr.timeout = 10000;
      xhr.onerror = xhr.ontimeout = fallback;
      xhr.onload = function () {
        if (xhr.status !== 200) return fallback();
        var data;
        try { data = JSON.parse(xhr.responseText); } catch (e) { return fallback(); }
        result(data);
      };
      xhr.send();
    } catch (e) { fallback(); }
  }
  function start() {
    document.addEventListener("keydown", function (e) {
      if (!panel) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (busy) return;
      var k = e.keyCode;
      if (k === 461 || k === 27 || k === 8) close();
      else if (k === 13 && !e.repeat && buttons[index]) buttons[index].click();
      else if (k === 37 || k === 38) select(index - 1);
      else if (k === 39 || k === 40) select(index + 1);
    }, true);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || panel || playing) return;
      if (Date.now() - lastCheck > 21600000) check(false);
      else notify();
    });
    check(false);
  }
  return {
    start: start, notify: notify,
    check: function () { check(true); },
    notes: function () {
      show("What’s new in v" + current, komaRelease.notes, "Release notes for this installation.");
      button("Back", close);
      button("Check for updates", function () { check(true); });
    }
  };
})();
