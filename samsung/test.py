"""Exercise the packaged widget in Chromium using simulated Tizen APIs."""
from pathlib import Path
import os, tempfile, zipfile, json
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
metadata=json.loads((root/'latest.json').read_text())
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    with zipfile.ZipFile(root/metadata['file']) as z:
        assert z.testzip() is None
        z.extractall(folder)
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1920,'height':1080})
    p.set_default_timeout(4500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""
    window.calls=[]; window.listener=null; window.fail=false;
    window.tizen={application:{
      launch:function(id,ok){calls.push(id);ok()},
      getCurrentApplication:function(){return {appInfo:{id:"KomaTVqn90.Player"},exit:function(){calls.push("exit")}}}
    },tvinputdevice:{registerKey:function(k){calls.push(k)}},systeminfo:{getCapability:function(){return '8.0'}}};
    window.webapis={productinfo:{getRealModel:function(){return "QN90D"},getFirmware:function(){return "test-fw"}},
    avplay:{open:function(s){calls.push("open");if(fail)throw Error("fallback")},
      setDisplayRect:function(){},setListener:function(l){listener=l},prepareAsync:function(ok){ok()},
      play:function(){calls.push("play")},pause:function(){calls.push("pause")},
      seekTo:function(t){calls.push(t)},getDuration:function(){return 120000},
      stop:function(){calls.push('stop')},close:function(){calls.push('close')}}};
    """)
    def route(r):
        if 'latest.json' in r.request.url:
            return r.fulfill(json=metadata,headers={'Access-Control-Allow-Origin':'*'})
        if '127.0.0.1' not in r.request.url: return r.abort()
        req=r.request.post_data_json
        result={'media':[{'title':{'english':'Test title'},'episodes':2,'id':5,'genres':['Drama']}],'pageInfo':{}} if req['action']=='list' else [{'url':'https://xanivsrc1.org/sample.m3u8'}]
        r.fulfill(json={'result':result},headers={'Access-Control-Allow-Origin':'*'})
    p.route('http**://**/*',route)
    p.goto((Path(folder)/'index.html').as_uri())
    def key(n):
        p.evaluate("n=>document.dispatchEvent(new KeyboardEvent('keydown',{keyCode:n,bubbles:true}))",n)
    def click(s):p.get_by_role('button',name=s,exact=True).click()
    p.locator("#fullTitle").get_by_text("Test title").wait_for()
    p.locator(".card").click()
    p.keyboard.press("Enter")
    p.wait_for_function("() => document.body.classList.contains('using-av')")
    assert p.evaluate("calls.includes('play')")
    p.evaluate('listener.oncurrentplaytime(14000)')
    key(10252)
    assert p.evaluate("calls.includes('pause')")
    key(39)
    assert p.locator('#seekTime').inner_text()=='0:24'
    assert not p.evaluate("calls.includes(24000)")
    key(10009)
    assert p.evaluate("playing && video.paused") and not p.locator("#seekTime").is_visible()
    key(39);key(13)
    assert p.evaluate("calls.includes(24000) && video.paused")
    key(10252)
    assert not p.locator("#bar").is_visible()
    key(38)
    assert p.locator("#bar").is_visible()
    key(415)
    assert not p.locator("#bar").is_visible()
    key(39)
    p.evaluate("heldSince-=900;lastStep-=200")
    key(39)
    assert p.locator("#seekTime").inner_text()=="1:04"
    assert p.evaluate("calls.filter(x=>typeof x==='number').length===1")
    key(415)
    assert p.evaluate("calls.includes(64000) && !video.paused") and not p.locator("#bar").is_visible()
    key(39)
    p.wait_for_function("!overlayOpen",timeout=6500)
    assert p.evaluate("preview===null && video.currentTime===64")
    key(10009)
    assert p.evaluate("calls.includes('close') && !playing")
    assert 'Resume' in p.locator('.sel').inner_text()
    key(10009)
    click("Diagnostics")
    assert "QN90D" in p.locator('#body').inner_text()
    click("Play local test")
    p.wait_for_function("document.querySelector('video').currentTime>0.1")
    key(10009)
    click("Check for updates")
    p.locator('#updates').get_by_text('You’re up to date').wait_for()
    key(10009)
    metadata['version']='9.9.9'
    p.evaluate("""() => {
      tizen.ApplicationControlData=function(k,v){this.key=k;this.value=v};
      tizen.ApplicationControl=function(op,a,b,c,d){this.data=d};
      tizen.application.launchAppControl=function(control,id,ok){
        window.link=[id,control.data[0].key,control.data[0].value[0]];ok();
      }
    }""")
    click("Check for updates")
    click("Open in TV-Store")
    assert p.evaluate('link')==['A2STVStore.Store','app','KomaTVqn90.Player']
    p.evaluate('delete tizen.application.launchAppControl')
    click("Check for updates")
    click("Open in TV-Store")
    assert p.evaluate('calls.includes("A2STVStore.Store")')
    click("Search")
    p.keyboard.press('Enter')
    p.keyboard.type('test')
    p.locator("input").evaluate("e=>e.dispatchEvent(new KeyboardEvent('keydown',{keyCode:65376,bubbles:true}))")
    p.locator('.card').click()
    p.evaluate("fail=true;start({url:'https://example.org/blocked.m3u8'},false)")
    p.wait_for_function("document.getElementById('screen').style.display==='none'")
    assert p.evaluate("log.some(x=>x.indexOf('trying HTML')>=0)")
    assert not errors,errors
    print('Widget navigation, simulated AVPlay, resume, diagnostics, MP4, updates and fallback passed.')
    browser.close()
