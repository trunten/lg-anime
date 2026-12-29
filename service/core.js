// Only installed modules may process lookups. Never load executable code from the feed.
var providers = exports.providers = {xanime: require("./providers/xanime")};
exports.run = function (p, get, done) {
  var q = String(p.q || "").slice(0, 100);
  if (p.action === "pair" && /^(open|poll|close)$/.test(p.op) && typeof p.op === "string")
    return get("koma-tv-pair.trunten-atp.workers.dev","/"+p.op,
      JSON.stringify({slot:p.slot,reader:p.reader}),done);
  if (p.action === "account") {
    if (typeof p.auth !== "string" || !/^[a-zA-Z0-9._~-]{20,7500}$/.test(p.auth)) throw Error("Invalid session");
    return get("graphql.anilist.co","/",JSON.stringify({query:p.query,variables:p.variables}),
      done,false,null,p.auth);
  }
  if (p.action === "providers")
    return get("trunten.github.io", "/lg-anime/providers.json", null, done);
  if (p.action === "updates")
    return get("trunten.github.io", "/lg-anime/apps.json", null, done);
  if (p.action === "list") {
    var query =
      "query($q:String,$page:Int){Page(page:$page,perPage:12){pageInfo{hasNextPage}media(type:ANIME,isAdult:false,search:$q,sort:" +
      (q ? "SEARCH_MATCH" : p.top ? "SCORE_DESC" : "TRENDING_DESC") +
      "){id idMal title{romaji english}coverImage{large}episodes nextAiringEpisode{episode} seasonYear format averageScore genres description(asHtml:false)}}}";
    return get(
      "graphql.anilist.co",
      "/",
      JSON.stringify({
        query: query,
        variables: {
          q: q || null,
          page: Math.min(100, Math.max(1, +p.page || 1))
        }
      }),
      function (d) {
        if (!d.data || !d.data.Page) throw Error("AniList returned no page");
        done(d.data.Page);
      }
    );
  }
  var id = p.provider || "xanime";
  if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(providers, id))
    throw Error("Unknown provider");
  var adapter = providers[id];
  adapter.run(p, function (host,path,body,next,raw) {
    get(host,path,body,next,raw,adapter.referer);
  }, done);
};
