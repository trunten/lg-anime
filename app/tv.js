"use strict";
function $(id) {
  return document.getElementById(id);
}
function el(tag, where, txt, cls) {
  var a = document.createElement(tag);
  a.textContent = txt || "";
  a.className = cls || "";
  where.appendChild(a);
  return a;
}
var body = $("body"),
  nav = $("nav"),
  video = $("v"),
  items = [],
  focusItem,
  tab = 0,
  page = 1,
  q = "",
  listing,
  selected,
  ep = 1,
  mode,
  seq = 0,
  playing = false,
  clip = false,
  barTimer,
  streams = [],
  source = 0,
  cues = [],
  log = [],
  bridges = [],
  storeOK = true;
function read(k, f) {
  try {
    return JSON.parse(localStorage.getItem(k)) || f;
  } catch (e) {
    return f;
  }
}
function save(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {
    storeOK = false;
    note("TV storage unavailable");
  }
}
var library = read("library", {}),
  dub = read("dub", false),
  auto = read("auto", true);
function note(t) {
  $("note").textContent = t;
}
function rpc(p, cb) {
  var token = seq;
  serviceCall(p, function (problem, d) {
    if (
      !problem ||
      /No matching|No sub|No dub|Episode unavailable|HTTP 4/.test(problem)
    )
      return cb(problem, d);
    record("TV service • " + problem);
    function fail(msg) {
      if (token === seq) cb(problem + " / " + msg);
    }
    function get(h, path, b, next, raw) {
      var x = new XMLHttpRequest();
      x.open(b ? "POST" : "GET", "https://" + h + path, true);
      x.timeout = 12000;
      if (b) x.setRequestHeader("Content-Type", "application/json");
      x.onload = function () {
        if (token !== seq) return;
        if (x.status !== 200) return fail("web HTTP " + x.status);
        try {
          next(raw ? x.responseText : JSON.parse(x.responseText));
        } catch (e) {
          fail(e.message);
        }
      };
      x.onerror = function () {
        fail("web connection failed");
      };
      x.ontimeout = function () {
        fail("web timeout");
      };
      x.send(b);
    }
    try {
      browserCore.run(p, get, function (result) {
        if (token === seq) {
          record("Browser fallback worked");
          cb(null, result);
        }
      });
    } catch (e) {
      fail(e.message);
    }
  });
}
function record(t) {
  log.unshift(t);
  log.length = Math.min(6, log.length);
  if ($("test")) $("test").textContent = log.join("\n");
}
function serviceCall(p, cb) {
  var bridge,
    timer,
    s = seq,
    finished = false;
  function end(err, result) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    var i = bridges.indexOf(bridge);
    if (i >= 0) bridges.splice(i, 1);
    if (s === seq || p.action==="updates" || p.action==="providers" || p.action==="account" || p.action==="pair") cb(err, result);
  }
  timer = setTimeout(function () {
    end("Service timeout");
  }, 38000);
  try {
    bridge = new window.webOSServiceBridge();
    bridges.push(bridge);
    bridge.onservicecallback = function (str) {
      var r;
      try {
        r = JSON.parse(str);
      } catch (e) {
        return end("Invalid service response");
      }
      end(
        r.problem || r.errorText || (!r.result ? "Empty response" : ""),
        r.result
      );
    };
    bridge.call("luna://org.koma.uj.service/lookup", JSON.stringify(p));
  } catch (e) {
    end("TV service unavailable");
  }
}
function fitTitle(node, text, size) {
  node.textContent = text;
  node.style.fontSize = size + "px";
  while ((node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) && size > 20) {
    size -= 2;
    node.style.fontSize = size + "px";
  }
}
function mark(a) {
  if (!a || a === focusItem) return;
  if (a.komaTitle && $("fullTitle")) {
    fitTitle($("fullTitle"), a.komaTitle, 40);
    $("browseLabel").textContent = $("browseLabel").contextLabel + a.komaInfo;
  }
  if (focusItem && focusItem !== a) {
    focusItem.classList.remove("sel");
    focusItem.blur();
  }
  focusItem = a;
  a.classList.add("sel");
}
function control(a, fn) {
  items.push(a);
  a.onmousemove = function () {
    mark(a);
  };
  a.onclick = function () {
    mark(a);
    fn();
  };
  return a;
}
function btn(where, t, fn, cls) {
  return control(el("button", where, t, cls), fn);
}
function reset(m) {
  account.cancel();
  seq++;
  mode = m;
  items = [];
  focusItem = null;
  body.innerHTML = "";
  nav.innerHTML = "";
  note("");
  el("img", nav).src = "icon.png";
  el("strong", nav, "KOMA");
  ["Trending", "Top rated", "Search", "My list", "Diagnostics", "Sources", "AniList"].forEach(
    function (n, i) {
      btn(
        nav,
        n,
        function () {
          tab = i;
          page = 1;
          q = "";
          home();
        },
        i === tab ? "active" : ""
      );
    }
  );
  mark(items[tab]);
}
function title(m) {
  return m.title.english || m.title.romaji;
}
function count(m) {
  return m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : m.episodes;
}
function home() {
  setTimeout(komaUpdates.notify, 0);
  reset("home");
  if (tab === 6) return account.screen();
  if (tab === 5) return sources.screen();
  if (tab === 4) return diagnostics();
  if (tab === 2 && !q) {
    el("h1", body, "Search anime");
    var field = el("input", body);
    field.maxLength = 100;
    field.placeholder = "Enter a title";
    control(field, function () {
      field.focus();
    });
    var submit = function () {
      if (field.value.trim()) {
        q = field.value.trim();
        home();
      }
    };
    btn(body, "Search", submit);
    field.onkeydown = function (e) {
      if (e.keyCode === 13) {
        e.stopPropagation();
        field.blur();
        submit();
      }
    };
    mark(field);
    return;
  }
  if (tab === 3) {
    account.enter();
    var a = Object.keys(library)
      .map(function (k) {
        return library[k];
      })
      .filter(function (r) {
        return account.visible(r);
      })
      .sort(function (a, b) {
        return b.time - a.time;
      });
    page = Math.min(page, Math.ceil(a.length / 12) || 1);
    return grid({
      media: a.slice((page - 1) * 12, page * 12).map(function (r) {
        return r.m;
      }),
      pageInfo: { hasNextPage: a.length > page * 12 }
    });
  }
  note("Loading AniList…");
  rpc({ action: "list", page: page, q: q, top: tab === 1 }, function (err, d) {
    if (!err && (!d || !d.pageInfo || !Array.isArray(d.media))) err = "Invalid catalogue";
    if (err) {
      record("AniList • " + err);
      var cached = tab === 0 && page === 1 && read("last", null);
      if (cached && cached.pageInfo && Array.isArray(cached.media)) {
        grid(cached);
        note("Saved catalogue • " + err);
        return;
      }
      note(err);
      mark(btn(body, "Retry", home));
      return;
    }
    if (tab === 0 && page === 1) save("last", d);
    grid(d);
  });
}
function grid(d, idx) {
  setTimeout(komaUpdates.notify, 0);
  reset("grid");
  d.media = d.media.filter(function (m) {
    return m && m.id && m.title && (typeof m.title.english === "string" || typeof m.title.romaji === "string") && Array.isArray(m.genres);
  });
  listing = d;
  var pager = el("div", body);
  pager.id = "page";
  if (tab === 3) account.filters(pager);
  if (page > 1)
    btn(pager, "‹ Previous", function () {
      page--;
      home();
    });
  if (d.pageInfo.hasNextPage)
    btn(pager, "Next ›", function () {
      page++;
      home();
    });
  var label = el("h1", body,
    ["Trending now", "Top rated", "Results for “" + q + "”", "My list"][tab] + "   ·   " + page);
  label.id = "browseLabel";
  label.contextLabel = label.textContent;
  var heading = el("div", body);
  heading.id = "fullTitle";
  heading.setAttribute("aria-live", "polite");
  var g = el("div", body);
  g.id = "grid";
  d.media.forEach(function (m, i) {
    var r = library[m.id] || {},
      b = btn(
        g,
        "",
        function () {
          selected = m;
          ep = account.next(m);
          detail();
        },
        "card"
      );
    var pic = el("span", b, "", "poster");
    cover(m, pic);
    el(
      "span",
      pic,
      account.badge(r) || (r.pos
        ? "Resume E" + r.ep
        : r.done
          ? "Watched E" + r.ep
          : (m.format || "Anime") +
            "  •  " +
            (m.averageScore ? m.averageScore + "%" : "New")),
      "badge"
    );
    b.komaTitle = title(m);
    b.komaId=m.id;
    b.komaInfo = [m.format, m.seasonYear].filter(Boolean).map(function (v) {
      return "   •   " + v;
    }).join("");
    b.setAttribute("aria-label", b.komaTitle);
    var caption = el("span", b, b.komaTitle, "name");
    // Keep season labels together when a few characters would spill onto line three.
    if (caption.scrollHeight > caption.clientHeight) caption.style.fontSize = "20px";
    if (i === (idx || 0)) mark(b);
  });
  if (!d.media.length && tab === 3 && account.active()) mark(items[7]);
  if (!d.media.length)
    note(
      tab === 3
        ? (account.active() ? "No titles here yet • check the status filter or sync in AniList." : "Save a title or start watching to add it here.")
        : "No results found."
    );
}
function cover(m, where, cls) {
  var img = el("img", where, "", cls);
  img.alt = "";
  img.onerror = function () {
    var f = el("div", where, title(m), cls || "");
    f.style.cssText =
      "background:linear-gradient(140deg,hsl(" +
      ((m.id * 67) % 360) +
      ",32%,34%),#222138);padding:30px;color:white;font-weight:bold;overflow:hidden;word-wrap:break-word";
    where.replaceChild(f, img);
  };
  if (m.coverImage && /^https:\/\//.test(m.coverImage.large))
    img.src = m.coverImage.large;
}
function update(fields) {
  var r = library[selected.id] || { m: selected };
  Object.keys(fields).forEach(function (k) {
    r[k] = fields[k];
  });
  r.time = Date.now();
  library[selected.id] = r;
  account.persist();
}
function detail(which) {
  reset("detail");
  var m = selected,
    r = library[m.id] || {},
    a = el("article", body),
    n = count(m);
  cover(m, a, "cover");
  el(
    "small",
    a,
    [
      m.format,
      m.seasonYear,
      m.averageScore ? m.averageScore + "% score" : "",
      n ? n + " episodes" : ""
    ]
      .filter(Boolean)
      .join("   •   ")
  );
  fitTitle(el("h1", a), title(m), 46);
  el("div", a, m.genres.slice(0, 4).join("   /   "), "meta");
  el(
    "p",
    a,
    (m.description || "")
      .replace(/<[^>]*>/g, "")
      .replace(/&amp;/g, "&")
      .slice(0, 300)
  );
  function step(k) {
    ep = Math.min(n || 9999, Math.max(1, ep + k));
    detail(k);
  }
  var controls = {};
  [-10, -1].forEach(function (k) {
    controls[k] = btn(a, String(k), function () {
      step(k);
    });
  });
  controls[0] = btn(
    a,
    (r.ep === ep && r.pos ? "Resume" : "Play") + "   •   E" + ep,
    function () {
      watch(0);
    }
  );
  [1, 10].forEach(function (k) {
    controls[k] = btn(a, "+" + k, function () {
      step(k);
    });
  });
  var row = el("div", a);
  row.style.marginTop = "18px";
  controls.lang = btn(row, dub ? "Dub" : "Sub", function () {
    dub = !dub;
    save("dub", dub);
    detail("lang");
  });
  controls.list = btn(row, r.saved ? "✓ Saved" : "+ My list", function () {
    if (account.active()) return account.edit();
    update({ saved: !r.saved });
    detail("list");
  });
  controls.auto = btn(row, "Autoplay " + (auto ? "on" : "off"), function () {
    auto = !auto;
    save("auto", auto);
    detail("auto");
  });
  account.summary(a,r);
  var choices = sources.choices();
  if (choices.length > 1) {
    choices.unshift("");
    var at = Math.max(0,choices.indexOf(r.preferred));
    controls.provider = btn(row,at ? browserCore.providers[choices[at]].name : "Source • Auto",function () {
      update({preferred:choices[(at+1)%choices.length]});
      detail("provider");
    });
  }
  mark(controls[which] || controls[0]);
}
function requestEpisode(m, num, lang, cb) {
  sources.lookup(sources.plan(),m,num,lang,cb);
}
var remaining = [];
function watch(retry) {
  if (mode === "waiting") return;
  if (!retry) remaining = sources.plan((library[selected.id] || {}).preferred);
  mode = "waiting";
  seq++;
  note("Finding " + (dub ? "dub" : "sub") + " • episode " + ep + "…");
  sources.lookup(remaining, selected, ep, dub, function (err, d) {
    if (err) {
      record("Episode " + ep + " • " + err);
      detail();
      note(err);
      return;
    }
    streams = d;
    source = 0;
    record(browserCore.providers[d[0].provider].name + " • episode " + ep + " • " + d.length + " link(s)");
    start(d[0], false);
  });
}
var preview = null, heldKey = 0, heldSince = 0, lastStep = 0, lastPress = 0;
var overlayOpen = false, toastTimer, started = false;
function clock(t) {
  t = Math.max(0, Math.floor(t));
  var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + ("0" + t % 60).slice(-2);
}
function lengthSeconds() {
  var d = video.duration;
  return isFinite(d) && d > 0 ? d : 0;
}
function message(text) {
  clearTimeout(toastTimer);
  $("playerMessage").textContent = text;
  $("playerMessage").style.display = text ? "block" : "none";
  if (text) toastTimer = setTimeout(function () { message(""); }, 3000);
}
function hideBar() {
  clearTimeout(barTimer);
  overlayOpen = false;
  heldKey = 0;
  preview = null;
  $("bar").style.display = "none";
  $("screen").classList.remove("controlsOpen");
}
function drawBar() {
  if (!overlayOpen || !playing) return;
  var d = lengthSeconds(), now = Math.max(0, video.currentTime || 0);
  if (!d) preview = null;
  if (preview !== null) preview = Math.min(preview, Math.max(0,d - 1));
  var seeking = preview !== null;
  var pct = d ? Math.min(100, now * 100 / d) : 0;
  $("played").style.width = pct + "%";
  $("positionDot").style.left = pct + "%";
  $("elapsed").textContent = clock(now);
  $("duration").textContent = d ? clock(d) : "--:--";
  $("remaining").textContent = d ? clock(Math.ceil(d - now)) + " left" : "";
  $("playerState").textContent = seeking ? "SEEK" : video.paused ? "PAUSED" : "PLAYING";
  $("seekMarker").style.display = $("seekTime").style.display = seeking ? "block" : "none";
  if (seeking) {
    var target = preview * 100 / d;
    $("seekMarker").style.left = target + "%";
    $("seekTime").style.left = Math.max(5, Math.min(95, target)) + "%";
    $("seekTime").textContent = clock(preview);
  }
  $("playerHint").textContent = seeking ?
    "←  →   Adjust       OK   Jump       Back   Cancel" :
    (video.paused ? "OK   Play" : "OK   Pause") +
    (d ? "       ←  →   Preview seek" : "") + "       Back   Exit";
}
function bar() {
  if (!playing) return;
  clearTimeout(barTimer);
  overlayOpen = true;
  $("screen").classList.add("controlsOpen");
  $("bar").style.display = "block";
  $("playerTitle").textContent = clip ? "Decoder check" : title(selected);
  $("playerEpisode").textContent = clip ? "" : "EPISODE " + ep;
  drawBar();
  if (!video.paused) barTimer = setTimeout(hideBar, 5000);
}
function seekStep(k) {
  var d = lengthSeconds(), time = Date.now();
  if (!d || !started) { bar(); return; }
  if (heldKey !== k || time - lastPress > 700) {
    heldSince = time;
    lastStep = 0;
  }
  heldKey = k;
  lastPress = time;
  if (lastStep && time - lastStep < 155) return;
  lastStep = time;
  var held = time - heldSince;
  var delta = held >= 3000 ? 120 : held >= 1500 ? 60 : held >= 750 ? 30 : 10;
  var from = preview === null ? Math.floor(video.currentTime || 0) : preview;
  preview = Math.max(0, Math.min(Math.max(0, Math.floor(d)-1),
    from + ((k === 37 || k === 412) ? -delta : delta)));
  bar();
}
function confirmSeek(resume) {
  var dest = preview;
  hideBar();
  if (dest !== null) {
    try {
      video.currentTime = dest;
      $("caption").textContent = "";
    } catch (e) {
      message("Could not seek to " + clock(dest));
      record("Seek • " + (e.name || "Unavailable"));
    }
  }
  if (resume && video.paused) play();
  else if (!resume && video.paused) bar();
}
document.onkeyup = function(e) { if (e.keyCode === heldKey) heldKey = 0; };
function parseVtt(t) {
  function seconds(s) {
    return s.split(":").reduce(function (v, n) {
      return v * 60 + Number(n);
    }, 0);
  }
  t.replace(/\r/g, "")
    .split(/\n\n+/)
    .forEach(function (b) {
      var m = b.match(/([\d.:]+) --> ([\d.:]+).*\n([\s\S]+)/);
      if (m)
        cues.push([seconds(m[1]), seconds(m[2]), m[3].replace(/<[^>]*>/g, "")]);
    });
}
var lastSave = 0,
  timeout;
function start(x, test) {
  seq++;
  playing = true;
  clip = test;
  cues = [];
  lastSave = 0;
  $("screen").style.display = "block";
  started = false;
  hideBar();
  message("Opening video…");
  if (!clip && !dub && !x.caption) record("No subtitle track supplied");
  if (x.caption && !dub)
    rpc({ action: "captions", provider:x.provider, url: x.caption }, function (e, t) {
      if (e || typeof t !== "string") {
        record("Captions • " + e);
        message("Captions unavailable");
      } else parseVtt(t);
    });
  timeout = setTimeout(function () {
    failure("Start timeout");
  }, 30000);
  try {
    video.src = x.url;
    if (playing) play();
  } catch (e) {failure("Player unavailable");}
}
function play() {
  var token = seq,
    p = video.play();
  if (p && p.catch)
    p.catch(function (e) {
      if (token === seq && playing) failure(e.name);
    });
}
function progress(done) {
  if (!clip && (done || video.currentTime > 2))
    update({
      ep: ep,
      pos: done ? 0 : Math.floor(video.currentTime),
      done: done
    });
}
function stop(done) {
  if (!playing) return;
  seq++;
  clearTimeout(timeout);
  hideBar();
  message("");
  started = false;
  progress(done);
  playing = false;
  video.pause();
  video.removeAttribute("src");
  video.load();
  $("screen").style.display = "none";
  $("caption").textContent = "";
  if (clip) home();
  else detail();
}
function failure(reason) {
  if (!playing) return;
  record((clip ? "MP4" : "HLS") + " • " + reason);
  var another = !clip && source + 1 < streams.length;
  var retry = !clip && remaining.length;
  stop(false);
  if (another) start(streams[++source], false);
  else if (retry) watch(true);
  else note("Playback failed • " + reason + " • See Diagnostics");
}
video.onerror = function () {
  if (video.error) failure("media error " + video.error.code);
};
video.onloadedmetadata = function () {
  if (!playing || clip) return;
  var r = library[selected.id];
  if (r && r.ep === ep && r.pos && r.pos < video.duration - 3)
    try {
      video.currentTime = r.pos;
    } catch (e) {}
};
video.onplaying = function () {
  if (!playing) return;
  clearTimeout(timeout);
  if (started) return;
  started = true;
  message("");
  record(
    (clip ? "MP4" : "HLS") +
      " • playing " +
      video.videoWidth +
      " × " +
      video.videoHeight
  );
  hideBar();
};
video.ontimeupdate = function () {
  if (!playing) return;
  drawBar();
  var t = video.currentTime,
    line = "";
  if (!clip && Math.abs(t - lastSave) > 10) {
    progress(false);
    lastSave = t;
  }
  for (var i = 0; i < cues.length; i++)
    if (cues[i][0] <= t && t < cues[i][1]) {
      line = cues[i][2];
      break;
    }
  if ($("caption").textContent !== line) $("caption").textContent = line;
};
video.onended = function () {
  var next = !clip && auto && ep < count(selected);
  if (playing && !clip) account.finished();
  stop(true);
  if (next) {
    ep++;
    detail();
    watch(0);
  }
};
function toggle() {
  if (preview !== null) return confirmSeek(false);
  if (video.paused) { hideBar(); play(); }
  else { video.pause(); bar(); }
}
video.onclick = toggle;
function diagnostics() {
  el("h1", body, "Diagnostics");
  el(
    "div",
    body,
    "Koma TV  " + komaRelease.version + "    /    " + navigator.userAgent.slice(0, 115),
    "meta"
  );
  el(
    "p",
    body,
    "Native HLS   " +
      (video.canPlayType("application/vnd.apple.mpegurl") || "not reported") +
      "    •    TV bridge   " +
      (window.webOSServiceBridge ? "present" : "missing") +
      "    •    Storage   " +
      (storeOK ? "available" : "error")
  );
  mark(
    btn(body, "Play local test", function () {
      start({ url: "check.mp4" }, true);
    })
  );
  btn(body, "Check connections", function () {
    seq++;
    record("Checking AniList…");
    rpc({ action: "list", q: "Cowboy Bebop" }, function (e, d) {
      record("AniList • " + (e || (d && Array.isArray(d.media) ? d.media.length + " matches" : "Invalid catalogue")));
      record("Checking episode lookup…");
      requestEpisode(
        { id: 1, title: { romaji: "Cowboy Bebop" } },
        1,
        false,
        function (err, r) {
          record(
            "Episode lookup • " +
              (err || r.length + " link(s) found, playback untested")
          );
        }
      );
    });
  });
  btn(body, "Check for updates", komaUpdates.check);
  btn(body, "Release notes", komaUpdates.notes);
  el("div", body, log.join("\n"), "").id = "test";
}
function back() {
  if (mode === "filters") return home();
  if (mode === "accountEdit") return detail("list");
  if (mode === "pair" || mode === "accountPrompt") return home();
  if (playing && preview !== null) {
    hideBar();
    if (video.paused) bar();
    return;
  }
  if (playing) return stop(false);
  if (mode === "waiting") return detail();
  if (mode === "detail")
    return tab === 3 ? home() : grid(listing, listing.media.indexOf(selected));
  if (tab === 2 && q) {
    q = "";
    page = 1;
    return home();
  }
  if (tab || page > 1) {
    tab = 0;
    q = "";
    page = 1;
    return home();
  }
  if (window.webOS && window.webOS.platformBack) window.webOS.platformBack();
  else window.close();
}
function move(k) {
  var f = focusItem.getBoundingClientRect(),
    best = Infinity,
    target;
  items.forEach(function (b) {
    var r = b.getBoundingClientRect(),
      dx = (r.left + r.right - f.left - f.right) / 2,
      dy = (r.top + r.bottom - f.top - f.bottom) / 2;
    var vert = k === 38 || k === 40,
      along = (vert ? dy : dx) * (k === 37 || k === 38 ? -1 : 1),
      side = Math.abs(vert ? dx : dy);
    if (
      along < 5 ||
      (!vert && side > 55) ||
      (vert && Math.abs(r.top - f.top) < 20)
    )
      return;
    var score = along + side * 1.6;
    if (score < best) {
      target = b;
      best = score;
    }
  });
  mark(target);
}
document.onkeydown = function (e) {
  var k = e.keyCode;
  if (
    k === 461 ||
    k === 27 ||
    (k === 8 && document.activeElement.tagName !== "INPUT")
  ) {
    e.preventDefault();
    back();
    return;
  }
  if (playing) {
    e.preventDefault();
    if (k === 37 || k === 39 || k === 412 || k === 417) seekStep(k);
    else if (k === 40 && !clip && preview === null && remaining.some(function (p) {return p.id !== streams[source].provider;})) {
      if (!e.repeat) {
        var current = streams[source].provider;
        while (remaining.length && remaining[0].id === current) remaining.shift();
        if (remaining.length) {stop(false);watch(true);}
        else bar();
      }
    }
    else if (k === 413) stop(false);
    else if (k === 415) confirmSeek(true);
    else if (k === 19) { video.pause(); bar(); }
    else if (k === 13 || k === 32 || k === 179) {
      if (!e.repeat) {
        if (k !== 13 && preview !== null) confirmSeek(true);
        else toggle();
      }
    } else if (k === 38 || k === 40 || k === 457) bar();
    return;
  }
  if (document.activeElement.tagName === "INPUT" && k !== 40 && k !== 38)
    return;
  if (mode === "waiting") return;
  if (k === 13) {
    e.preventDefault();
    focusItem.click();
  } else if (k >= 37 && k <= 40) {
    e.preventDefault();
    move(k);
  }
};
document.addEventListener("visibilitychange", function () {
  if (document.hidden && playing) {
    video.pause();
    hideBar();
    bar();
    progress(false);
  }
});
account.init();
home();
komaUpdates.start();
sources.init();
window.komaStarted();
