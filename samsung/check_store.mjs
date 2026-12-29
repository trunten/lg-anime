// Offline package + repository checks. --live verifies the pinned key, signed feed and hosted WGT.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,createPublicKey,verify} from "node:crypto";
import {execFileSync} from "node:child_process";
import {manifest,matchProvider} from "./store.mjs";
const read=name=>readFileSync(new URL(name,import.meta.url));
const digest=b=>createHash("sha256").update(b).digest("hex");
const release=JSON.parse(read("latest.json"));
const pkg=read(release.file);
assert.equal(pkg.length,release.store.size);
assert.equal(digest(pkg),release.store.sha256);
const expected=manifest(release,Date.now());
assert.throws(()=>manifest({...release,file:"../other.wgt"},Date.now()));
assert.throws(()=>manifest({...release,store:{...release.store,sha256:"wrong"}},Date.now()));
const pub=createPublicKey(read("repository.pem"));
assert(pub.asymmetricKeyDetails.modulusLength>=3072);
const fingerprint=digest(pub.export({type:"spki",format:"der"}));
console.log("Package",release.version,"matches. Fingerprint",fingerprint);
if(process.argv.includes("--live")){
  const base="https://koma.trunten-atp.workers.dev/";
  const get=url=>execFileSync("curl",["--fail","--silent","--show-error","--retry","2","--max-time","30",url],{maxBuffer:32*1024*1024});
  assert(get(base+"repository.pem").equals(read("repository.pem")));
  for (const name of ["repository.json.signed","k.signed"]) {
    const envelope=get(base+name);
    const i=envelope.indexOf(10);
    assert(i>0&&i<4096);
    const signature=Buffer.from(envelope.subarray(0,i).toString(),"base64");
    const payload=envelope.subarray(i+1);
    assert(verify("RSA-SHA256",payload,pub,signature));
    const doc=JSON.parse(payload);
    const age=Date.now()-Date.parse(doc.generatedAt);
    assert(age>=-3600000&&age<=604800000);
    const match=JSON.parse(get("https://raw.githubusercontent.com/trunten/matchday/main/samsung/latest.json"));
    const second=matchProvider(match);
    assert.deepEqual(doc,{...expected,providers:[expected.providers[0],second],generatedAt:doc.generatedAt});
    if(name==="k.signed"){
      const widget=get(second.releases[0].assets[0].browser_download_url);
      assert.equal(widget.length,match.store.size);
      assert.equal(digest(widget),match.store.sha256);
    }
    const asset=doc.providers[0].releases[0].assets[0];
    if (name==="k.signed") assert(get(asset.browser_download_url).equals(pkg));
  }
  console.log("Signed TV-Store repository and public widget verified");
}
