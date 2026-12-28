// Adapted from Koma server/stream-providers.js. See Koma-LICENSE.txt.
function records(data) {
  var p = data._objs;
  if (!Array.isArray(p) || p.length > 80000)
    throw Error("Unexpected provider format");
  function val(x) {
    var i = parseInt(x, 36);
    return typeof x === "string" && /^[a-z0-9]{1,6}$/.test(x) && i < p.length
      ? p[i]
      : x;
  }
  return p
    .filter(function (n) {
      return n && typeof n === "object" && !Array.isArray(n);
    })
    .map(function (n) {
      var r = Object.create(null);
      Object.keys(n).forEach(function (k) {
        r[k] = val(n[k]);
      });
      if (Array.isArray(r.track))
        r.track = r.track
          .slice(0, 12)
          .map(val)
          .map(function (t) {
            return t && val(t.trackPath || t.file || t.url || t.src);
          });
      return r;
    });
}
function safe(s) {
  return (
    typeof s === "string" &&
    /^https:\/\/(xanime\.me|xanivsrc\d{1,2}\.org)\/[a-zA-Z0-9_./?=&%+-]+$/.test(
      s
    )
  );
}
exports.run = function (p, get, done) {
  var q = String(p.q || "").slice(0, 100),
    id = +p.id,
    ep = +p.ep;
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
  if (p.action === "captions" && safe(p.url) && /\.vtt(\?|$)/.test(p.url))
    return get(
      p.url.split("/")[2],
      p.url.substring(p.url.indexOf("/", 8)),
      null,
      done,
      true
    );
  if (!id || !q || ep < 1 || ep > 9999 || ep % 1 || !ep)
    throw Error("Invalid selection");
  function lookup(path, cb) {
    get("xanime.me", path + "/q-data.json", null, function (d) {
      cb(records(d));
    });
  }
  get(
    "xanime.me",
    "/search/q-data.json?word=" + encodeURIComponent(q),
    null,
    function (d) {
      var s = records(d).filter(function (x) {
        return (
          x.aniPath &&
          (+x.al_id === id || (!+x.al_id && +p.mal && +x.ani_id_mal === +p.mal))
        );
      })[0];
      if (!s) throw Error("No matching series ID");
      var path = s.aniPath.replace(/^\/watch\//, "/title/");
      if (!/^\/title\/[\w-]+$/.test(path)) throw Error("Unknown series path");
      lookup(path, function (a) {
        var e = a.filter(function (x) {
          return (
            x.ep_id &&
            +x.ep_index === ep &&
            (!x.ani_id || +x.ani_id === +s.ani_id)
          );
        })[0];
        if (!e || !/^\d+$/.test(e.ep_id)) throw Error("Episode unavailable");
        var route = /^\/title\/\d+\/[\w-]+$/.test(e.epPath)
          ? e.epPath
          : "/title/" + Number(s.ani_id) + "/" + e.ep_id + "-episode-" + ep;
        lookup(route, function (rows) {
          var out = rows
            .filter(function (x) {
              return (
                +x.ep_id === +e.ep_id &&
                x.src_type === (p.dub ? "dub" : "sub") &&
                safe(x.souPath)
              );
            })
            .map(function (x) {
              return {
                url: x.souPath,
                caption: (x.track || []).filter(safe)[0]
              };
            });
          if (!out.length)
            throw Error("No " + (p.dub ? "dub" : "sub") + " stream found");
          done(out);
        });
      });
    }
  );
};
