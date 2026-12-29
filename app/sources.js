// ES5 for webOS 3.5. Settings are data only. The installed adapters own host policy.
var sources = (function () {
  "use strict";
  var adapters = browserCore.providers, ids = Object.keys(adapters);
  var settings, prefs, status, generation = 0, last = 0, busy = false;
  function defaults() {
    return {schema:1, revision:0, providers:ids.map(function (id) {
      return {id:id, enabled:true, hosts:[adapters[id].host], blockedMedia:[]};
    })};
  }
  function valid(d) {
    if (!d || d.schema !== 1 || typeof d.revision !== "number" ||
        !(d.revision >= 1 && d.revision <= 2147483647) || d.revision % 1 ||
        !Array.isArray(d.providers) || d.providers.length > 32) return false;
    var seen = [];
    return d.providers.every(function (p) {
      if (!p || typeof p.id !== "string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(p.id) ||
          seen.indexOf(p.id) !== -1) return false;
      seen.push(p.id);
      if (ids.indexOf(p.id) < 0) return true;
      var a = adapters[p.id];
      return typeof p.enabled === "boolean" && Array.isArray(p.hosts) &&
        p.hosts.length > 0 && p.hosts.length <= 3 && p.hosts.every(a.validHost) &&
        Array.isArray(p.blockedMedia) && p.blockedMedia.length <= 32 &&
        p.blockedMedia.every(a.validMedia);
    }) && ids.every(function (id) {return seen.indexOf(id) >= 0;});
  }
  function redraw() {
    if (tab === 5 && mode === "home" && $("sourceStatus"))
      $("sourceStatus").textContent = summary();
  }
  function refresh(manual) {
    if (busy || prefs.local || (!manual && last && Date.now()-last < 21600000)) return;
    last = Date.now();
    busy = true;
    var token = ++generation, ended = false, timer, x;
    function finish(d) {
      if (ended || token !== generation) return;
      ended = true;
      clearTimeout(timer);
      busy = false;
      if (valid(d) && d.revision >= settings.revision && JSON.stringify(d).length <= 16384) {
        if (d.revision > settings.revision) {
          settings = d;
          save("sourceFeed1",d);
          if (tab === 5 && mode === "home") home();
        }
        status = "Up to date";
      } else {
        status = "Update unavailable • kept " + (settings.revision ? "saved settings" : "built-in settings");
        last -= 20700000; // allow another check after 15 minutes
      }
      redraw();
    }
    function fallback() {
      if (ended || token !== generation) return;
      serviceCall({action:"providers"},function (err,d) {finish(err ? null : d);});
    }
    status = "Checking…";
    redraw();
    timer = setTimeout(function () {finish(null);},15000);
    try {
      x = new XMLHttpRequest();
      x.open("GET","https://trunten.github.io/lg-anime/providers.json?t="+last,true);
      x.timeout = 6000;
      x.onerror = x.ontimeout = fallback;
      x.onload = function () {
        if (x.status !== 200) return fallback();
        var data;
        try {if (x.responseText.length <= 16384) data = JSON.parse(x.responseText);} catch (e) {}
        finish(data);
      };
      x.send();
    } catch (e) {fallback();}
  }
  function init() {
    prefs = read("sourcePrefs1",{});
    if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) prefs = {};
    if (!Array.isArray(prefs.off)) prefs.off = [];
    var cached = read("sourceFeed1",null);
    settings = !prefs.local && valid(cached) ? cached : defaults();
    status = settings.revision ? "Saved settings" : "Built-in settings";
    refresh(false);
    if (typeof setInterval !== "undefined") setInterval(function () {if (!document.hidden) refresh(false);},900000);
    document.addEventListener("visibilitychange",function () {if (!document.hidden) refresh(false);});
  }
  function order(preferred) {
    var rows = settings.providers.filter(function (p) {return ids.indexOf(p.id) >= 0;});
    [prefs.first,preferred].forEach(function (id) {
      rows.forEach(function (p,i) {if (i && p.id === id) rows.unshift(rows.splice(i,1)[0]);});
    });
    return rows;
  }
  function enabled(p) {return p.enabled && prefs.off.indexOf(p.id) < 0;}
  function plan(preferred,only) {
    var queue = [];
    order(preferred).forEach(function (p) {
      if (!enabled(p) || (only && p.id !== only)) return;
      p.hosts.forEach(function (host,i) {
        if (p.hosts.indexOf(host) === i) queue.push({id:p.id,host:host,blocked:p.blockedMedia});
      });
    });
    return queue;
  }
  // Both the deadline and the navigation token apply to every individual lookup.
  function lookup(queue,m,num,lang,cb) {
    var token = seq, problem = "No sources enabled • check Sources";
    function next() {
      if (token !== seq) return;
      if (!queue.length) return cb(problem);
      var target = queue.shift(), done = false;
      var timer = setTimeout(function () {end("Lookup timed out");},25000);
      function end(err,data) {
        if (done || token !== seq) return;
        done = true;
        clearTimeout(timer);
        var links = [], seen = [];
        if (!err && Array.isArray(data)) data.slice(0,32).forEach(function (x) {
          if (!x || !adapters[target.id].safe(x.url) || seen.indexOf(x.url) >= 0 ||
              target.blocked.indexOf(x.url.split("/")[2]) >= 0) return;
          seen.push(x.url);
          links.push({url:x.url,caption:adapters[target.id].safe(x.caption) &&
            target.blocked.indexOf(x.caption.split("/")[2]) < 0 ? x.caption : null,provider:target.id});
        });
        if (links.length) return cb(null,links);
        problem = adapters[target.id].name + " • " + (err || "No usable links");
        record(problem);
        next();
      }
      try {
        rpc({action:"episode",provider:target.id,host:target.host,id:m.id,mal:m.idMal,
          q:m.title.romaji || m.title.english,ep:num,dub:lang},end);
      } catch (e) {if (done) throw e; end("Lookup failed");}
    }
    next();
  }
  function summary() {return status + "   •   Revision " + settings.revision;}
  function screen() {
    el("h1",body,"Playback sources");
    el("p",body,summary()).id = "sourceStatus";
    function change() {save("sourcePrefs1",prefs);home();}
    order().forEach(function (p) {
      var row = el("div",body), id = p.id, name = adapters[id].name;
      if (!p.enabled) {el("p",row,name+" • unavailable by remote policy");return;}
      btn(row,name + (enabled(p) ? "   On" : "   Off"),function () {
        if (enabled(p)) prefs.off.push(id);
        else prefs.off.splice(prefs.off.indexOf(id),1);
        change();
      });
      if (!enabled(p)) return;
      if (ids.length > 1) btn(row,prefs.first === id ? "Use default order" : "Try first",function () {
        prefs.first = prefs.first === id ? "" : id;
        change();
      });
      btn(row,"Test lookup",function () {
        seq++;
        note("Checking " + name + "…");
        lookup(plan("",id),{id:1,title:{romaji:"Cowboy Bebop"}},1,false,function (err,d) {
          note(err || name + " • " + d.length + " link(s) found • playback untested");
        });
      });
    });
    var actions = el("p",body);
    if (!prefs.local) btn(actions,"Refresh now",function () {refresh(true);});
    btn(actions,prefs.local ? "Enable remote updates" : "Use built-in settings",function () {
      generation++;
      busy = false;
      prefs.local = !prefs.local;
      var cached = read("sourceFeed1",null);
      settings = !prefs.local && valid(cached) ? cached : defaults();
      status = prefs.local ? "Built-in settings" : "Saved settings";
      change();
      refresh(true);
    });
    el("p",body,"Koma tries each available link in order. Your choices stay on this TV.");
    el("p",body,ids.length === 1 ? "One provider installed. Browsing and My list work independently." :
      "Choose a preferred source on a title or press Down during playback to try the next source.");
    mark(items[7]);
  }
  return {init:init,screen:screen,plan:plan,lookup:lookup,valid:valid,
    choices:function () {return order().filter(enabled).map(function (p) {return p.id;});}};
})();
