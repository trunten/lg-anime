// Public, read-only Apps2Samsung v1 repository. Only the fixed main-branch feed can publish.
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
  return {schemaVersion:1,repository:{id:"io.github.trunten.koma",name:"Koma TV",maintainer:"trunten",
    description:"Standalone Koma TV releases for Samsung Tizen.",homepage:github},
    generatedAt:new Date(Math.floor(now/300000)*300000).toISOString(),
    providers:[{id:"koma-tv",category:"media",url:metadata,source_url:github,displayName:"Koma TV",
      take:1,ok:true,latestTag:release.tag_name,releases:[release]}]};
}
// Workers on this compatibility date support manual redirects. Reject 3xx
// responses explicitly so neither upstream can redirect signing elsewhere.
async function release() {
  for (const url of [metadata,"https://trunten.github.io/lg-anime/samsung/latest.json"]) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try {
      const r=await fetch(url,{redirect:"manual",signal:controller.signal,
        headers:{"User-Agent":"KomaTV-Repository"},cf:{cacheTtl:120,cacheEverything:true}});
      if (r.status===200) return manifest(await r.json(),Date.now());
    } catch {
      // Timeout, network error or malformed metadata. Try the other fixed origin.
    } finally { clearTimeout(timer); }
  }
  throw Error("No valid release");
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
