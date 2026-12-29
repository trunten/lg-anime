"use strict";
// This local service has no storage and accepts only the app's defined lookups.
var http = require("http"), https = require("https"), core = require("./core.js");
var roots = require("./roots.json"), idle;
function resetIdle() {
  clearTimeout(idle);
  idle = setTimeout(function () { server.close(); }, 300000);
}
var server = http.createServer(function (req, res) {
  if (req.headers.host !== "127.0.0.1:18746" || req.url !== "/lookup" ||
      (req.headers.origin && !/^(null|file:\/\/|tizen:\/\/[^/]+)$/.test(req.headers.origin))) {
    res.writeHead(403); res.end(); return;
  }
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  if (req.method !== "POST" || req.headers["content-type"] !== "application/json") {
    res.writeHead(400); res.end(); return;
  }
  resetIdle();
  var input = "", sent = false;
  function finish(err, result) {
    if (sent) return;
    sent = true;
    res.writeHead(200, {"Content-Type":"application/json"});
    res.end(JSON.stringify(err ? {problem:String(err.code || err.message || err).slice(0,100)} : {result:result}));
  }
  function fail(e) { finish(e); }
  function get(host, path, body, callback, raw, referer, auth) {
    if (sent) return;
    var headers = {"Accept":raw ? "text/vtt" : "application/json", "Accept-Encoding":"identity", "User-Agent":"KomaTV/0.5"};
    if (auth && host === "graphql.anilist.co") headers.Authorization = "Bearer " + auth;
    if (body) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(body);
    } else if (referer) headers.Referer = referer;
    var out = https.request({hostname:host,servername:host,path:path,headers:headers,
      ca:roots, rejectUnauthorized:true,method:body?"POST":"GET"}, function (r) {
      if (r.statusCode !== 200) { r.resume(); fail(Error(host+" HTTP "+r.statusCode)); return; }
      var data = "";
      r.setEncoding("utf8");
      r.on("error",fail);
      r.on("data",function (chunk) {
        data += chunk;
        if (data.length > 3000000) { fail(Error("Response too large")); out.abort(); }
      });
      r.on("end",function () {
        if (!sent) try { callback(raw ? data : JSON.parse(data)); } catch(e) { fail(e); }
      });
    });
    out.on("error",fail);
    out.setTimeout(10000,function () { fail(Error(host+" timeout")); out.abort(); });
    out.end(body || "");
  }
  req.on("data",function (c) { if (input.length < 16384) input += c; });
  req.on("end",function () {
    try {
      if (input.length >= 16384) throw Error("Invalid request");
      var p = JSON.parse(input);
      if (["list","episode","captions","updates","providers","account","pair"].indexOf(p.action) === -1) throw Error("Unknown request");
      if (p.action === "updates") return get("trunten.github.io","/lg-anime/samsung/latest.json",null,function (r) {finish(null,r);});
      core.run(p,get,function (result) {finish(null,result);});
    } catch(e) { fail(e); }
  });
});
server.listen(18746,"127.0.0.1");
resetIdle();
