// Shared ES5 client. Only AniList receives the bearer. The relay gets sealed bytes.
var account = (function () {
  "use strict";
  var session, pairing, epoch=0, busy=false, ready=false, timer, skip=false,
    status="", last=0, filter="", retryAt=0, local, seen=0;
  var names={CURRENT:"Watching",PLANNING:"Planning",COMPLETED:"Completed",
    PAUSED:"Paused",DROPPED:"Dropped",REPEATING:"Rewatching"};
  var fields="id mediaId status progress updatedAt score(format:POINT_100)";
  var listQuery="query KomaList($user:Int!,$page:Int!){Page(page:$page,perPage:50){pageInfo{hasNextPage} "+
    "mediaList(userId:$user,type:ANIME,sort:MEDIA_ID){"+fields+
    " media{id idMal isAdult title{romaji english}coverImage{large}episodes nextAiringEpisode{episode} seasonYear format averageScore genres description(asHtml:false)}}}}";
  var viewer="query KomaViewer{Viewer{id name}}";
  function send(p,cb) {
    serviceCall(p,function(err,d){
      if(!err) return cb(null,d);
      // No retry of an ambiguous mutation. Only fall back if the service never started.
      if(!/TV service unavailable|Local lookup offline/.test(err))return cb(err);
      try {
        browserCore.run(p,function(host,path,body,next,raw,ref,auth){
          var x=new XMLHttpRequest();
          x.open("POST","https://"+host+path,true);
          x.timeout=12000;
          x.setRequestHeader("Content-Type","application/json");
          if(auth && host==="graphql.anilist.co")x.setRequestHeader("Authorization","Bearer "+auth);
          x.onerror=x.ontimeout=function(){cb("Offline");};
          x.onload=function(){
            var data;
            if(x.status!==200)return cb("HTTP "+x.status);
            try {data=JSON.parse(x.responseText);} catch(e){return cb("Invalid response");}
            next(data);
          };
          x.send(body);
        },function(data){cb(null,data);});
      } catch(e){cb("Unavailable");}
    });
  }
  function api(auth,query,variables,cb) {
    var version=epoch;
    send({action:"account",auth:auth,query:query,variables:variables},function(err,r){
      if(version!==epoch)return;
      if(err||!r||r.errors||!r.data){
        var code=(r&&r.errors&&r.errors[0]||{}).status;
        if(code===401||/401|403/.test(err))return cb("Sign in again to sync");
        if(code===429||/429/.test(err))retryAt=Date.now()+65000;
        return cb("Sync paused • changes saved on this TV");
      }
      cb(null,r.data);
    });
  }
  function relay(op,p,cb){
    send({action:"pair",op:op,slot:p.slot,reader:p.reader},cb||function(){});
  }
  function cancel(){
    var p=pairing;
    pairing=null;
    if(p){clearTimeout(p.timer);relay("close",p);}
  }
  function hex(){
    var bytes=nacl.randomBytes(24),out="";
    for(var i=0;i<bytes.length;i++)out+=("0"+bytes[i].toString(16)).slice(-2);
    return out;
  }
  function bytes(t){var b=atob(t),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
  function panel(m,t){
    reset(m);
    var a=el("section",body);
    a.id="accountPanel";
    el("h1",a,t);
    return a;
  }
  function prompt(t,desc,label,fn,edit){
    var a=panel(edit?"accountEdit":"accountPrompt",t);
    el("p",a,desc);
    mark(btn(a,"Cancel",function(){if(edit)detail("list");else home();}));
    btn(a,label,fn);
  }
  function pair(){
    var a=panel("pair","Connect AniList"),p;
    mark(btn(a,"Cancel",home));
    try {
      p={slot:hex(),reader:hex(),key:nacl.randomBytes(32),until:Date.now()+300000};
    } catch(e){note("Secure pairing unavailable on this TV");return;}
    pairing=p;
    note("Preparing your code…");
    function fail(msg){
      if(pairing!==p)return;
      cancel();home();note(msg);
    }
    function poll(){
      if(pairing!==p)return;
      if(Date.now()>=p.until)return fail("Code expired • try again");
      relay("poll",p,function(err,r){
        if(pairing!==p)return;
        if(Date.now()>=p.until||/410/.test(err))return fail("Code expired • try again");
        if(err||!r||!r.payload){
          note(err?"Reconnecting…":"Waiting for approval on your phone…");
          p.timer=setTimeout(poll,3000);return;
        }
        var token;
        try{
          var b=bytes(r.payload),plain=nacl.secretbox.open(b.subarray(24),b.subarray(0,24),p.key);
          if(!plain)throw Error();
          token=String.fromCharCode.apply(null,plain);
        }catch(e){return fail("Invalid response • scan a fresh code");}
        note("Checking your AniList account…");
        api(token,viewer,{},function(problem,d){
          if(pairing!==p)return;
          var u=d&&d.Viewer;
          if(problem||!u||!u.id||!u.name)return fail("Could not verify AniList • try again");
          prompt("Connect "+u.name+"?","This TV will save your sign-in and sync your anime list and finished episodes. Only confirm your own account.","Connect",function(){
            connect({id:u.id,name:u.name,auth:token});
          });
        });
      });
    }
    relay("open",p,function(err,r){
      if(pairing!==p)return;
      if(err||!r||!r.ok)return fail("Pairing service unavailable • try again");
      var url="https://trunten.github.io/lg-anime/login/#pair="+p.slot+"."+
        btoa(String.fromCharCode.apply(null,p.key)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=/g,"");
      var qr=qrcode(0,"M");qr.addData(url);qr.make();
      var canvas=el("canvas",a),size=qr.getModuleCount(),step=Math.floor(565/(size+8));
      canvas.id="accountQR";canvas.width=canvas.height=step*(size+8);
      var ctx=canvas.getContext("2d");
      ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle="black";
      for(var i=0;i<size;i++)for(var j=0;j<size;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*step,(i+4)*step,step,step);
      el("p",a,"Scan with your phone and check that the codes match.");
      el("strong",a,p.slot.slice(0,6).toUpperCase());
      el("p",a,"Approve Koma TV on AniList, then confirm your username here. This code expires in five minutes.");
      poll();
    });
  }
  function active(){return !!session;}
  function key(){return session?"anilist.list."+session.id:"library";}
  function persist(){save(key(),library);}
  function pending(){return Object.keys(library).filter(function(id){return library[id].pending;});}
  function state(){
    var n=pending().length;
    return (status||"Connected")+(n?"   •   "+n+" pending":"")+(!storeOK?"   •   Storage unavailable":"");
  }
  function render(){
    if(playing)return;
    if(tab===3&&mode==="grid"){
      var id=focusItem&&focusItem.komaId,idx=items.indexOf(focusItem);
      skip=true;home();
      var item=items.filter(function(i){return id&&i.komaId===id;})[0];
      if(item)mark(item);else if(!id&&items[idx])mark(items[idx]);
      if(status!=="Synced"||pending().length)note(state());
    }else if(tab===6&&mode==="home"&&$("syncState"))$("syncState").textContent=state();
  }
  function connect(u){
    if(session && session.id!==u.id){home();note("Sign out before switching accounts");return;}
    epoch++;clearTimeout(timer);busy=false;ready=false;last=retryAt=0;
    session=u;
    try {localStorage.setItem("anilist.session",JSON.stringify(u));}
    catch(e){session=null;library=local;home();note("TV storage full • sign-in cancelled");return;}
    library=read(key(),{});filter="";
    status="Connecting…";home();sync();
  }
  function logout(){
    epoch++;clearTimeout(timer);busy=false;ready=false;last=retryAt=0;
    try {localStorage.removeItem("anilist.session");localStorage.removeItem(key());}
    catch(e){note("Could not clear account storage");return;}
    session=null;library=local;filter="";status="";home();
  }
  function init(){
    local=library;
    var u=read("anilist.session",null);
    if(u&&u.id&&u.name&&u.auth){session=u;library=read(key(),{});setTimeout(sync,0);}
    document.addEventListener("visibilitychange",function(){if(!document.hidden&&active())sync();});
    if(typeof setInterval!=="undefined")setInterval(function(){
      if(active()&&!document.hidden&&!playing&&Date.now()-last>240000)sync();
    },60000);
  }
  function screen(){
    var a=el("section",body);a.id="accountPanel";
    el("h1",a,session?"AniList   /   "+session.name:"AniList");
    if(!session){
      el("p",a,"Sync your anime list, ratings and finished episodes across devices. Your current local list stays on this TV.");
      mark(btn(a,"Sign in with QR",pair));return;
    }
    el("p",a,state()).id="syncState";
    mark(btn(a,"Sync now",sync));
    btn(a,"Import local list",merge);
    btn(a,"Sign in again",pair);
    btn(a,"Sign out",function(){
      prompt("Sign out?",(pending().length?"Any unsent changes will be discarded. ":"")+
        "Remove this sign-in and synced copy from the TV and return to your local list. AniList keeps your online list.","Sign out now",logout);
    });
    el("p",a,"My list follows AniList. Finish an episode to update progress. The exact position within an episode stays on this TV.");
  }
  function merge(){
    if(!ready||busy||status.indexOf("Synced")!==0){note("Wait for sync, then choose Import local list again");sync();return;}
    var ids=Object.keys(local).filter(function(id){
      var r=local[id];return r.m&&(r.saved||r.pos||r.done)&&!library[id];
    });
    if(!ids.length){note("No new local titles to import");return;}
    prompt("Import "+ids.length+" local titles?","Only missing titles will be added. Existing online entries stay unchanged. This TV keeps its original list.","Import",function(){
      ids.forEach(function(id){
        if(library[id])return;
        var r=JSON.parse(JSON.stringify(local[id]));
        library[id]=r;
        var n=r.done?r.ep:0;
        queue(r,{status:n&&r.m.episodes===n?"COMPLETED":n||r.pos?"CURRENT":"PLANNING",progress:n},true);
      });
      persist();home();sync();
    });
  }
  function queue(r,changes,importing){
    var p=r.pending||{id:r.entry||0,base:r.changed||0};
    if(changes.remove)p={remove:true,id:r.entry||0,base:r.changed||0};
    else{
      if(p.remove)p={id:r.entry||0,base:r.changed||0};
      Object.keys(changes).forEach(function(k){p[k]=r[k]=changes[k];});
    }
    if(importing)p.importing=true;
    r.pending=p;r.saved=!p.remove;r.time=Date.now();
    if(!importing){persist();if(!busy)sync();}
  }
  function current(){
    return library[selected.id]||(library[selected.id]={m:selected});
  }
  function finished(){
    if(!session)return;
    var r=current();
    if((r.pending&&r.pending.remove)||ep<=(r.progress||0)||r.status==="COMPLETED")return;
    queue(r,{progress:ep,status:selected.episodes===ep?"COMPLETED":"CURRENT"});
  }
  function edit(){
    var r=current();
    if(!r.saved){queue(r,{status:"PLANNING"});detail("list");note(state());return;}
    var a=panel("accountEdit",title(selected)),row=el("div",a);
    function change(v){queue(r,v);detail("list");note(state());}
    el("p",row,"AniList   •   "+names[r.status]+"   •   "+(r.progress||0)+" episodes finished");
    Object.keys(names).forEach(function(k){
      btn(row,names[k],function(){
        var v={status:k};
        if(k==="COMPLETED"&&selected.episodes)v.progress=selected.episodes;
        change(v);
      },r.status===k?"active":"");
    });
    var rating=el("div",a);
    el("p",rating,"Rating   •   "+(r.score?r.score+"/100":"Unrated"));
    for(var i=0;i<=10;i++)(function(n){
      btn(rating,n?String(n):"Clear",function(){change({score:n*10});});
    })(i);
    mark(btn(a,"Back",function(){detail("list");}));
    btn(a,"Remove from list",function(){
      prompt("Remove from AniList?",title(selected)+" will be removed from your online list on all devices, including its progress and rating.","Confirm removal",function(){
        change({remove:true});
      },true);
    });
  }
  function summary(a,r){
    if(!session)return;
    el("p",a,r.saved?"AniList   •   "+names[r.status]+"   •   "+(r.progress||0)+" finished"+
      (r.score?"   •   "+r.score+"/100":"")+(r.pending?"   •   Sync pending":""):"AniList   •   Not on list").style.height="40px";
  }
  function badge(r){
    if(!session||!r.saved)return "";
    if(r.status==="COMPLETED")return "Completed";
    if(r.pos&&r.ep>(r.progress||0))return "Resume E"+r.ep;
    if(r.status==="CURRENT"||r.status==="REPEATING"){
      if(r.progress&&count(r.m)&&r.progress>=count(r.m))return "Caught up";
      return "Next E"+next(r.m);
    }
    return names[r.status]||"";
  }
  function next(m){
    var r=library[m.id]||{};
    if(!session)return r.ep||1;
    if(r.status==="COMPLETED")return r.pos?r.ep:1;
    if(r.pos&&r.ep>(r.progress||0))return r.ep;
    return Math.min(count(m)||9999,(r.progress||0)+1)||1;
  }
  function visible(r){
    if(!session)return r.saved||r.pos||r.done;
    if(r.pending&&r.pending.remove)return false;
    if(filter==="resume")return r.status==="CURRENT"||r.status==="REPEATING"||(!r.status&&r.pos);
    if(filter)return r.saved&&filter===r.status;
    return r.saved||r.pos;
  }
  function filters(where){
    if(!session)return;
    btn(where,filter==="resume"?"Continue watching":names[filter]||"All statuses",function(){
      var a=panel("filters","My list");
      ["","resume"].concat(Object.keys(names)).forEach(function(k){
        var b=btn(a,k==="resume"?"Continue watching":names[k]||"All statuses",function(){
          filter=k;page=1;home();
        },k===filter?"active":"");
        if(k===filter)mark(b);
      });
    });
  }
  function accept(r,e){
    r.entry=e.id;r.status=e.status;r.progress=e.progress||0;r.score=e.score||0;
    r.changed=e.updatedAt;r.saved=true;r.time=Math.max(r.time||0,e.updatedAt*1000);
    if(r.ep<=r.progress){r.pos=0;r.done=true;}
  }
  function reconcile(rows){
    var all={},id;
    rows.forEach(function(e){
      var m=e.media;
      if(!m||m.isAdult||!m.id||!m.title||!Array.isArray(m.genres)||!names[e.status])return;
      id=m.id;
      var r=library[id]||{},p=r.pending;
      r.m=m;
      // Never transfer a stale deletion to a recreated or edited entry.
      if(p&&(p.importing||(p.id&&p.id!==e.id)||(p.remove&&(p.id!==e.id||p.base!==e.updatedAt)))){
        if(!p.importing)seen++;
        delete r.pending;p=null;
      }
      accept(r,e);
      if(p){
        p.id=e.id;
        if(p.progress!=null&&p.progress<=e.progress){delete p.progress;delete p.status;}
        if(p.status==="PLANNING"&&!p.base)delete p.status;
        if(!p.remove&&p.progress==null&&p.score==null&&!p.status)delete r.pending;
        else{
          ["progress","status","score"].forEach(function(k){if(p[k]!=null)r[k]=p[k];});
          r.saved=!p.remove;
        }
      }
      all[id]=r;
    });
    Object.keys(library).forEach(function(id){
      if(all[id])return;
      var r=library[id],p=r.pending;
      if(p&&p.remove)return;
      if(r.entry){if(p)seen++;return;}
      if(p||r.pos||r.preferred)all[id]=r;
    });
    library=all;persist();
  }
  function fail(msg){
    busy=false;status=msg;last=Date.now();render();
  }
  function sync(){
    if(!session||busy)return;
    if(Date.now()<retryAt){status="AniList busy • retry shortly";render();return;}
    busy=true;status="Syncing…";seen=0;
    if($("syncState"))$("syncState").textContent=state();
    var rows=[],ids={};
    function fetchPage(n){
      api(session.auth,listQuery,{user:session.id,page:n},function(err,d){
        var page=d&&d.Page;
        if(err||!page||!page.pageInfo||typeof page.pageInfo.hasNextPage!=="boolean"||
            !Array.isArray(page.mediaList)||page.mediaList.some(function(e){return !e||!e.id||!e.mediaId;}))
          return fail(err||"Incomplete list • kept the last copy");
        for(var i=0;i<page.mediaList.length;i++){
          var entry=page.mediaList[i];
          if(ids[entry.mediaId]||!entry.media||entry.media.id!==entry.mediaId||!names[entry.status])
            return fail("List changed during sync • retry");
          ids[entry.mediaId]=true;
        }
        rows=rows.concat(page.mediaList);
        if(page.pageInfo.hasNextPage){
          if(n>=200||!page.mediaList.length)return fail("Incomplete list • kept the last copy");
          var version=epoch;
          timer=setTimeout(function(){if(version===epoch)fetchPage(n+1);},2200);return;
        }
        reconcile(rows);ready=true;
        if(pending().length)render();
        drain();
      });
    }
    if(ready)return fetchPage(1);
    api(session.auth,viewer,{},function(err,d){
      if(err||!d.Viewer||d.Viewer.id!==session.id)return fail(err||"Please sign in again");
      fetchPage(1);
    });
  }
  function drain(){
    var id=pending()[0],r=library[id];
    if(!id){
      busy=false;last=Date.now();
      status=seen?"Synced • kept newer website edits":"Synced";
      render();return;
    }
    var p=r.pending,stamp=JSON.stringify(p),query,vars;
    if(p.remove){
      query="mutation KomaRemove($id:Int!){DeleteMediaListEntry(id:$id){deleted}}";
      vars={id:p.id};
    }else{
      var args=["mediaId:$media"],defs=["$media:Int!"];
      vars={media:+id};
      ["status","progress","score"].forEach(function(k){
        if(p[k]==null)return;
        defs.push("$"+k+":"+(k==="status"?"MediaListStatus":"Int")+"!");
        args.push((k==="score"?"scoreRaw":k)+":$"+k);
        vars[k]=p[k];
      });
      query="mutation KomaSave("+defs.join(",")+"){SaveMediaListEntry("+args.join(",")+"){"+fields+"}}";
    }
    api(session.auth,query,vars,function(err,d){
      if(err)return fail(err);
      var result=d.SaveMediaListEntry;
      if(p.remove?!(d.DeleteMediaListEntry&&d.DeleteMediaListEntry.deleted):
         !result||!result.id||result.mediaId!==+id)return fail("Sync paused • check your list");
      if(JSON.stringify(r.pending)===stamp){
        if(p.remove)delete library[id];
        else{accept(r,result);delete r.pending;}
      }else if(result){
        r.entry=r.pending.id=result.id;r.changed=r.pending.base=result.updatedAt;
      }else{
        delete r.entry;r.pending.id=0;r.pending.base=0;
      }
      persist();
      if(!pending().length)return drain();
      var version=epoch;
      timer=setTimeout(function(){if(version===epoch)drain();},2200);
    });
  }
  function enter(){
    if(skip){skip=false;return;}
    if(session)sync();
  }
  return {badge:badge,init:init,cancel:cancel,screen:screen,visible:visible,persist:persist,active:active,
    summary:summary,filters:filters,edit:edit,next:next,finished:finished,enter:enter};
})();
