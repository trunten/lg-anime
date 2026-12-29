"""Run against the unpacked LG app and the Samsung widget. No external traffic."""
import json, os, sys, tempfile, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
feed=json.loads((root/'providers.json').read_text())
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    with zipfile.ZipFile(root/'samsung'/json.loads((root/'samsung/latest.json').read_text())['file']) as z:
        z.extractall(temp)
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    for app in [Path(sys.argv[1]) if len(sys.argv)>1 else root/'app',Path(temp)]:
        p=b.new_page(viewport={'width':1920,'height':1080})
        p.set_default_timeout(4000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        config=json.loads(json.dumps(feed))
        def route(r):
            if 'providers.json' in r.request.url and config:
                return r.fulfill(json=config,headers={'Access-Control-Allow-Origin':'*'})
            return r.abort()
        p.route('http**://**/*',route)
        p.goto((app/'index.html').resolve().as_uri())
        def click(label):p.get_by_role('button',name=label,exact=True).click()
        click("Sources")
        p.wait_for_function("sources.plan().length && localStorage.sourceFeed1")
        assert p.evaluate("sources.valid("+json.dumps(feed)+")")
        assert p.evaluate("document.querySelector('#nav').lastChild.offsetTop<110")
        click("Xanime On")
        assert not p.evaluate("sources.plan().length")
        p.reload()
        click("Sources")
        click("Xanime Off")
        assert p.evaluate("sources.plan().length===1")
        config['revision']+=1
        config['providers'][0]['hosts']=['attacker.invalid']
        click("Refresh now")
        p.wait_for_function("document.getElementById('sourceStatus').textContent.indexOf('unavailable')>=0")
        assert p.evaluate("sources.plan()[0].host==='xanime.me'")
        config['providers'][0]['hosts']=['backup.xanime.me','xanime.me']
        click("Refresh now")
        p.wait_for_function("sources.plan().length===2")
        config=None
        p.reload()
        assert p.evaluate("sources.plan()[0].host==='backup.xanime.me'")
        click("Sources")
        click("Use built-in settings")
        assert p.evaluate("sources.plan().length===1")
        # Substitute a second adapter only in memory. Exercise the real queue and player transitions.
        p.evaluate("""() => {
          const check = (ok,msg) => {if(!ok)throw Error(msg)};
          const media = {id:1,title:{english:'Example'},genres:[],episodes:4};
          const good = {url:'https://xanivsrc1.org/a.m3u8'};
          const second = {id:'fixture',host:'test',blocked:[]};
          browserCore.providers.fixture=browserCore.providers.xanime;
          let calls=[],late,deadline,results=0;
          const oldTimer=window.setTimeout;
          window.setTimeout=(fn,ms)=>ms===25000?(deadline=fn,0):oldTimer(fn,ms);
          rpc=(req,cb)=>{calls.push(req.provider);if(req.provider==='fixture')cb(null,[good]);else late=cb};
          function run(){
            sources.lookup(sources.plan().concat(second),media,1,false,(err,d)=>{
              check(!err && d[0].provider==='fixture','fallback'); results++;
            });
          }
          run(); deadline(); late(null,[good]); check(results===1,'late reply');
          run(); late(null,[null,{url:'https://untrusted.invalid/a'}]);check(results===2,'invalid');
          run(); seq++; late('offline'); deadline();check(results===2,'cancel');
          rpc=(req,cb)=>cb(null,[good,good]);
          let q=sources.plan();q[0].blocked=['xanivsrc1.org'];
          sources.lookup(q,media,1,false,(err,d)=>check(err && !d,'blocked'));
          window.setTimeout=oldTimer;
          selected=media;ep=1;detail();
          const realPlan=sources.plan;
          sources.plan=()=>realPlan().concat(second);
          let position=18;
          video={pause(){},load(){},play(){},removeAttribute(){},get currentTime(){return position},
            set currentTime(t){position=t},duration:200};
          watch(0); check(playing && streams.length===1,'dedup');
          failure('simulated');check(playing && streams[0].provider==='fixture','media recovery');
          check(library[1].pos===18,'resume');
          failure('simulated');check(!playing && mode==='detail','exhausted');
          rpc=(req,cb)=>{late=cb};
          watch(0);back();late(null,[good]);check(!playing && mode==='detail','back');
        }""")
        assert not errors,errors
        p.close()
        print(app,'passed feed, offline, settings, timeout, cancellation, lookup and playback recovery')
    b.close()
