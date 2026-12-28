var fs = require("fs"),
  core = require("./service/core"),
  exec = require("child_process").execFileSync;
function get(h, p, b, cb) {
  var a = ["-sS", "--max-time", "18", "https://" + h + p];
  if (b) a.push("-H", "Content-Type: application/json", "-d", b);
  var str = exec("curl", a, { encoding: "utf8", maxBuffer: 4000000 });
  cb(JSON.parse(str));
}
core.run({ action: "list" }, get, function (d) {
  console.log(d.media.length);
});
core.run({ q: "Cowboy Bebop", id: 1, ep: 1 }, get, function (d) {
  console.log(d.length, !!d[0].caption);
});
