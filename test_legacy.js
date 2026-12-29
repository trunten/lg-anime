// Run against an extracted IPK with Node 0.12.18 (V8 3.28), offline only.
var fs = require("fs"), vm = require("vm"), assert = require("assert");
var base = process.argv[2] + "/usr/palm/", root = base + "applications/org.koma.uj/";
var nodes = {}, requests = [];
function element(tag) {
  return {
    tagName: tag.toUpperCase(), children: [], style: {},
    appendChild: function (n) {this.children.push(n); return n;},
    removeChild: function (n) {n.removed = true;},
    classList: {add: function () {}, remove: function () {}},
    blur: function () {}, focus: function () {}, setAttribute: function () {}
  };
}
var ctx = {
  document: {
    createElement: element,
    getElementById: function (id) {return nodes[id];},
    addEventListener: function () {}, removeEventListener: function () {}
  },
  setTimeout: function () {}, clearTimeout: function () {},
  addEventListener: function () {}, removeEventListener: function () {},
  webOSServiceBridge: function () {
    this.call = function (url, payload) {requests.push(JSON.parse(payload));};
  }
};
ctx.self = ctx.window = ctx;
"startup retryStart startReason startTitle body nav v note".split(" ").forEach(function (id) {
  nodes[id] = element("div"); nodes[id].parentNode = element("body");
});
vm.createContext(ctx);
var html = fs.readFileSync(root+"index.html", "utf8");
html.replace(/<script src="([^"]+)"/g, function (_, name) {
  vm.runInContext(fs.readFileSync(root+name, "utf8"),ctx,{filename:name});
});
assert.strictEqual(nodes.nav.children[2].textContent,"Trending");
assert.strictEqual(requests[0].action,"list");
assert(nodes.startup.removed);
ctx.tab = 2;
ctx.home();
var field = nodes.body.children[1];
field.value = " Test ";
nodes.body.children[2].onclick();
assert.strictEqual(requests[requests.length-1].q,"Test");
["main.js","core.js"].forEach(function (name) {
  new vm.Script(fs.readFileSync(base+"services/org.koma.uj.service/"+name,"utf8"));
});
console.log("V8 "+process.versions.v8+" passed menu, catalogue request, search and service syntax");
