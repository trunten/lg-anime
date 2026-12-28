"use strict";
var samsung = (function () {
  var api = window.webapis || {}, tv = window.tizen || {};
  var media = api.avplay, info = api.productinfo, service = "Not checked";
  function value(fn) { try {return fn() || "Unknown";} catch(e) {return "Unknown";} }
  function launch(suffix) {
    try {
      var packageId = tv.application.getCurrentApplication().appInfo.id.split(".")[0];
      tv.application.launch(packageId+"."+suffix,function(){},function(e){service=e.name;});
    } catch(e) { service = "Browser only"; }
  }
  function call(p, callback) {
    var start = Date.now(), ended = false, requested = false;
    function finish(err,data) {
      if (ended) return;
      ended = true;
      callback(err,data);
    }
    function unavailable() {
      if (!tv.application || Date.now()-start>3600) {
        service="Browser fallback";
        return finish("Local lookup offline");
      }
      if (!requested) {requested=true;launch("Lookup");}
      setTimeout(send,250);
    }
    function send() {
      var xhr = new XMLHttpRequest();
      try {
        xhr.open("POST","http://127.0.0.1:18746/lookup",true);
        xhr.timeout=35000;
        xhr.setRequestHeader("Content-Type","application/json");
        xhr.onerror=unavailable;
        xhr.ontimeout=function(){finish("Lookup timeout");};
        xhr.onload=function(){
          var r;
          if(xhr.status!==200) return finish("Local HTTP "+xhr.status);
          try {r=JSON.parse(xhr.responseText);}catch(e){return finish("Invalid response");}
          service="Connected";
          finish(r.problem,r.result);
        };
        xhr.send(JSON.stringify(p));
      } catch(e) {unavailable();}
    }
    send();
  }
  function details() {
    return "Model  "+value(function(){return info.getRealModel() || info.getModel();})+
      "    •    Tizen  "+value(function(){return tv.systeminfo.getCapability("http://tizen.org/feature/platform.version");})+
      "    •    Firmware  "+value(function(){return info.getFirmware();});
  }
  function exit() {
    try {tv.application.getCurrentApplication().exit();}catch(e){window.close();}
  }
  function init() {
    ["MediaPlayPause","MediaPlay","MediaPause","MediaStop","MediaFastForward","MediaRewind"].forEach(function(k){
      try {tv.tvinputdevice.registerKey(k);} catch(e) {}
    });
    launch("Lookup");
  }

  // Provide the same events and second-based clock as the shared HTML player.
  function player(html) {
    var nativeActive=false, ready=false, epoch=0, url="", limit, pos=0, duration=0, paused=true;
    var obj=document.getElementById("av");
    var adapter={error:null,canPlayType:function(t){return html.canPlayType(t);}};
    function dispatch(name) {if (adapter[name]) adapter[name]();}
    ["onerror","onloadedmetadata","onplaying","ontimeupdate","onended","onclick"].forEach(function(name){
      html[name]=function(){if(!nativeActive) dispatch(name);};
    });
    function release() {
      ++epoch;
      clearTimeout(limit);
      if(nativeActive) {
        try {media.stop();}catch(e){}
        try {media.close();}catch(e){}
      }
      nativeActive=ready=false;
      obj.style.display="none";
      html.style.display="block";
      document.body.classList.remove("using-av");
    }
    function fallback(reason) {
      record("AVPlay • "+String(reason).slice(0,65)+" • trying HTML video");
      var resume=pos;
      release();
      html.src=url;
      if(resume>1) try {html.currentTime=resume;}catch(e){}
      play();
    }
    function open(src) {
      release();
      url=src;
      if (!media || !/^https:\/\//.test(src)) { html.src=src; return; }
      nativeActive=true;paused=true;pos=duration=0;
      var token=epoch;
      html.style.display="none";
      obj.style.display="block";
      document.body.classList.add("using-av");
      function fail(err){if(token===epoch) fallback(err && err.name || err || "Unavailable");}
      try {
        media.open(src);
        media.setDisplayRect(0,0,1920,1080);
        try {media.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX");}catch(e){}
        media.setListener({
          oncurrentplaytime:function(ms){if(token===epoch){pos=ms/1000;dispatch("ontimeupdate");}},
          onstreamcompleted:function(){if(token===epoch)dispatch("onended");},
          onerror:fail
        });
        limit=setTimeout(function(){fail("Preparation timed out");},15000);
        media.prepareAsync(function(){
          if(token!==epoch)return;
          clearTimeout(limit);
          try {
            ready=true;
            duration=Math.max(0,media.getDuration()/1000);
            dispatch("onloadedmetadata");
            if(!document.hidden)adapter.play();
          } catch(e){fail(e);}
        },fail);
      } catch(e){fail(e);}
    }
    Object.defineProperties(adapter,{
      src:{set:open},
      currentTime:{get:function(){return nativeActive?pos:html.currentTime;},set:function(seconds){
        if(!nativeActive)html.currentTime=seconds;
        else if(ready){media.seekTo(Math.round(seconds*1000));pos=seconds;}
      }},
      paused:{get:function(){return nativeActive?paused:html.paused;}},
      duration:{get:function(){return nativeActive?duration:html.duration;}},
      error:{get:function(){return nativeActive?null:html.error;}},
      videoWidth:{get:function(){return nativeActive?0:html.videoWidth;}},
      videoHeight:{get:function(){return nativeActive?0:html.videoHeight;}}
    });
    adapter.play=function(){
      if(!nativeActive) return html.play();
      if(!ready || !paused)return;
      try {media.play();paused=false;dispatch("onplaying");}catch(e){fallback(e.name);}
    };
    adapter.pause=function(){
      if(!nativeActive) return html.pause();
      if(ready&&!paused)try{media.pause();paused=true;}catch(e){}
    };
    adapter.removeAttribute=function(key){release();html.removeAttribute(key);};
    adapter.load=function(){html.load();};
    return adapter;
  }
  return {init:init, call:call, player:player, details:details, exit:exit,
    status:function(){return "AVPlay  "+(media?"Available":"Unavailable")+"    •    Lookup  "+service;}};
})();
samsung.init();
