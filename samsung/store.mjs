// Public, read-only Apps2Samsung v1 repository. Only the three fixed main-branch feeds can publish.
const github = "https://github.com/trunten/lg-anime";
const raw = "https://raw.githubusercontent.com/trunten/lg-anime/main/samsung/";
const metadata = raw + "latest.json";
const algorithm = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
const headers = {"access-control-allow-origin":"*", "cache-control":"public, max-age=120",
  "x-content-type-options":"nosniff"};
function base64(b){return btoa(String.fromCharCode(...new Uint8Array(b)));}
function bytes(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
export function manifest(m, now) {
  const {version:v,file,store:s} = m;
  if (typeof v!=="string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ||
      file!=="Koma_TV_"+v+".wgt" || !s || !Number.isSafeInteger(s.size) ||
      s.size<1 || s.size>536870912 || !/^[a-f0-9]{64}$/.test(s.sha256) ||
      !/^\d+(\.\d+)*$/.test(s.required) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s.published)) throw Error("Invalid release");
  const asset={name:file,browser_download_url:raw+file,size:s.size,digest:"sha256:"+s.sha256,
    package_version:v,app_id:"KomaTVqn90.Player",package_id:"KomaTVqn90",required_version:s.required};
  const release={tag_name:"v"+v,name:"Koma TV "+v,published_at:s.published,assets:[asset]};
  return {schemaVersion:1,repository:{id:"io.github.trunten.koma",name:"Trunten TV",maintainer:"trunten",
    description:"Koma TV, Matchday and Bingo Buddies for Samsung Tizen.",homepage:github},
    generatedAt:new Date(Math.floor(now/300000)*300000).toISOString(),
    providers:[{id:"koma-tv",category:"media",url:metadata,source_url:github,displayName:"Koma TV",
      take:1,ok:true,latestTag:release.tag_name,releases:[release]}]};
}
// Workers on this compatibility date support manual redirects. Reject 3xx
// responses explicitly so no upstream can redirect signing elsewhere.
const matchRepo="https://github.com/trunten/matchday";
const matchRaw="https://raw.githubusercontent.com/trunten/matchday/main/samsung/";
export function matchProvider(m){
  const {version:v,file,store:s}=m;
  if(typeof v!=="string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ||
    (file!=="Matchday-"+v+".wgt" && !(v==="4.2.0" && file==="PL-Extended-Highlights-v4.2.wgt"))) throw Error("Invalid Matchday release");
  // Use the same strict size, digest, timestamp and Tizen checks as Koma.
  const checked=manifest({version:v,store:s,file:"Koma_TV_"+v+".wgt"},0).providers[0];
  const entry=checked.releases[0];
  entry.name="Matchday "+v;
  Object.assign(entry.assets[0],{name:file,browser_download_url:matchRaw+file,
    app_id:"PLExtHigh1.PLExtendedHighlights",package_id:"PLExtHigh1"});
  return {...checked,id:"matchday",displayName:"Matchday",url:matchRaw+"latest.json",source_url:matchRepo};
}
const bingoRepo="https://github.com/trunten/tv-bingo";
const bingoRaw="https://raw.githubusercontent.com/trunten/tv-bingo/main/samsung/";
export function bingoProvider(m){
  const {version:v,file,store:s}=m;
  if(typeof v!=="string" || file!=="Bingo_Buddies_"+v+".wgt") throw Error("Invalid Bingo Buddies release");
  const checked=manifest({version:v,store:s,file:"Koma_TV_"+v+".wgt"},0).providers[0];
  const entry=checked.releases[0];
  entry.name="Bingo Buddies "+v;
  Object.assign(entry.assets[0],{name:file,browser_download_url:bingoRaw+file,
    app_id:"BingoBuds1.BingoBuddies",package_id:"BingoBuds1"});
  return {...checked,id:"bingo-buddies",category:"games",displayName:"Bingo Buddies",url:bingoRaw+"latest.json",source_url:bingoRepo};
}
async function readRelease(urls,parse) {
  for (const url of urls) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try {
      const r=await fetch(url,{redirect:"manual",signal:controller.signal,
        headers:{"User-Agent":"KomaTV-Repository"},cf:{cacheTtl:120,cacheEverything:true}});
      if (r.status===200) return parse(await r.json());
    } catch {
      // Timeout, network error or malformed metadata. Try the other fixed origin.
    } finally { clearTimeout(timer); }
  }
  throw Error("No valid release");
}
async function release(){
  const [k,m,b]=await Promise.all([
    readRelease([metadata,"https://trunten.github.io/lg-anime/samsung/latest.json"],data=>manifest(data,Date.now())),
    readRelease([matchRaw+"latest.json","https://trunten.github.io/matchday/samsung/latest.json"],matchProvider).catch(()=>null),
    readRelease([bingoRaw+"latest.json","https://trunten.github.io/tv-bingo/samsung/latest.json"],bingoProvider).catch(()=>null)
  ]);
  if(m) k.providers.push(m);
  if(b) k.providers.push(b);
  return k;
}
let key;
export default {
  async fetch(req,env) {
    const path=new URL(req.url).pathname;
    if (req.method==="OPTIONS")return new Response(null,{headers});
    if (!["GET","HEAD"].includes(req.method))return new Response(null,{status:405});
    if(path==="/repository.pem")return new Response(env.PUBLIC_KEY,{headers:{...headers,"content-type":"text/plain"}});
    if(path!=="/repository.json"&&path!=="/repository.json.signed"&&path!=="/k.signed")return new Response(null,{status:404});
    try {
      const data=JSON.stringify(await release(),null,2)+"\n";
      if (path==="/repository.json")return new Response(data,{headers:{...headers,"content-type":"application/json"}});
      if(!key)key=await crypto.subtle.importKey("pkcs8",bytes(env.SIGNING_KEY),algorithm,false,["sign"]);
      const signature=await crypto.subtle.sign(algorithm,key,new TextEncoder().encode(data));
      return new Response(base64(signature)+"\n"+data,{headers:{...headers,"content-type":"text/plain"}});
    } catch {
      return new Response("Release unavailable",{status:503,headers:{"cache-control":"no-store"}});
    }
  }
};

