(async function () {
  "use strict";
  const hash=location.hash.slice(1);
  history.replaceState(null,"",location.pathname);
  const $=id=>document.getElementById(id);
  function show(title,text,label,action){
    $("title").textContent=title;
    $("message").textContent=text;
    $("go").hidden=!label;
    $("go").textContent=label||"";
    $("go").onclick=action||null;
  }
  function failed(){
    show("Start again","Open AniList on your TV and scan a fresh code in your phone’s browser.");
  }
  if(window.top!==window.self)return failed();
  try {
    const args=new URLSearchParams(hash);
    const session="komaPair";
    if(args.has("pair")){
      sessionStorage.removeItem(session);
      if(!/^\d+$/.test(komaClient))return show("Setup pending","AniList registration is still pending. You can use Koma locally.");
      const [slot,key]=args.get("pair").split(".");
      if(!/^[a-f0-9]{48}$/.test(slot)||!/^([A-Za-z0-9_-]){43}$/.test(key))return failed();
      const state=Array.from(nacl.randomBytes(24),n=>n.toString(16).padStart(2,"0")).join("");
      $("code").textContent=slot.slice(0,6).toUpperCase();
      show("Check your TV","Does this code match the one on your TV? Continue only if you scanned it yourself.","Continue to AniList",()=>{
        sessionStorage.setItem(session,JSON.stringify({slot,key,state,expires:Date.now()+300000}));
        location.replace("https://anilist.co/api/v2/oauth/authorize?client_id="+komaClient+"&response_type=token&state="+state);
      });
      return;
    }
    const data=JSON.parse(sessionStorage.getItem(session));
    sessionStorage.removeItem(session);
    const token=args.get("access_token");
    if(!data||data.expires<Date.now()||args.get("state")!==data.state||
        !token||!/^[a-zA-Z0-9._~-]{20,7500}$/.test(token))return failed();
    const key=Uint8Array.from(atob(data.key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
    const nonce=nacl.randomBytes(24);
    const box=nacl.secretbox(new TextEncoder().encode(token),nonce,key);
    const payload=btoa(String.fromCharCode(...nonce,...box));
    const r=await fetch("https://koma-tv-pair.trunten-atp.workers.dev/send",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({slot:data.slot,payload}),credentials:"omit",redirect:"error"
    });
    if(!r.ok)return failed();
    $("code").textContent=data.slot.slice(0,6).toUpperCase();
    show("Finish on your TV","Check your username and confirm the connection on the TV. You can close this page.");
  } catch(e){failed();}
})();
