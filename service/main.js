var Service = require("webos-service"),
  svc = new Service("org.koma.uj.service"),
  https = require("https"),
  roots = require("./roots.json"),
  core = require("./core");
svc.register("lookup", function (msg) {
  var sent = false;
  function finish(v) {
    if (!sent) {
      sent = true;
      msg.respond(v);
    }
  }
  function fail(e) {
    finish({
      returnValue: true,
      problem: String(e.code || e.message || e).slice(0, 120)
    });
  }
  function get(host, path, body, next, raw, referer, auth) {
    if (sent) return;
    var h = {
      "User-Agent": "KomaTV/0.5",
      Accept: raw ? "text/vtt" : "application/json",
      "Accept-Encoding": "identity"
    };
    if (auth && host === "graphql.anilist.co") h.Authorization = "Bearer " + auth;
    if (body) {
      h["Content-Type"] = "application/json";
      h["Content-Length"] = Buffer.byteLength(body);
    } else if (referer) h.Referer = referer;
    var req = https.request(
      {
        hostname: host,
        servername: host,
        path: path,
        method: body ? "POST" : "GET",
        headers: h,
        ca: roots,
        rejectUnauthorized: true,
        agent: false
      },
      function (res) {
        if (res.statusCode !== 200) {
          res.resume();
          return fail(Error(host + " HTTP " + res.statusCode));
        }
        var b = "";
        res.setEncoding("utf8");
        res.on("error", fail);
        res.on("data", function (c) {
          b += c;
          if (b.length > 3000000) {
            fail(Error("Response too large"));
            req.abort();
          }
        });
        res.on("end", function () {
          if (!sent)
            try {
              next(raw ? b : JSON.parse(b));
            } catch (e) {
              fail(e);
            }
        });
      }
    );
    req.on("error", fail);
    req.setTimeout(11000, function () {
      fail(Error(host + " timeout"));
      req.abort();
    });
    req.end(body || "");
  }
  try {
    core.run(msg.payload, get, function (data) {
      finish({ returnValue: true, result: data });
    });
  } catch (e) {
    fail(e);
  }
});
