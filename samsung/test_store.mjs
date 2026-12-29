// Run with node --test samsung/test_store.mjs. No network or signing key required.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "./store.mjs";

const m=JSON.parse(readFileSync(new URL("latest.json",import.meta.url)));
const origins=["https://raw.githubusercontent.com/trunten/lg-anime/main/samsung/latest.json",
  "https://trunten.github.io/lg-anime/samsung/latest.json"];
for(const scenario of ["normal","redirect","missing","invalid","offline","both down"]){
  test(scenario,async t=>{
    const calls=[];
    t.mock.method(globalThis,"fetch",async (url,options)=>{
      calls.push([url,options.redirect]);
      if(scenario==="both down")return new Response("",{status:503});
      if(url===origins[0]){
        if(scenario==="redirect")return Response.redirect("https://example.org/");
        if(scenario==="missing")return new Response("",{status:404});
        if(scenario==="invalid")return Response.json({...m,store:null});
        if(scenario==="offline")throw Error("offline");
      }
      return Response.json(m);
    });
    const res=await worker.fetch(new Request("https://example.org/repository.json"),{});
    assert.deepEqual(calls,origins.slice(0,scenario==="normal"?1:2).map(url=>[url,"manual"]));
    if(scenario==="both down"){
      assert.equal(res.status,503);
      assert.equal(res.headers.get("cache-control"),"no-store");
    }else{
      assert.equal(res.status,200);
      assert.equal((await res.json()).providers[0].latestTag,"v"+m.version);
    }
  });
}
