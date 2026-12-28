"""Offline TV update UI tests. Simulates the Homebrew service without installing anything."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

feed = json.loads(Path("apps.json").read_text())
row = feed["packages"][0]
manifest = row["manifest"]
version = json.loads(Path("notes.json").read_text())["version"]
major, minor, patch = map(int, version.split("."))
future = f"{major}.{minor+10}.0"
errors = []


def release(v):
    row["version"] = manifest["version"] = v
    manifest["ipkUrl"] = "https://raw.githubusercontent.com/trunten/lg-anime/main/homebrew/org.koma.uj_"+v+"_all.ipk"
    manifest["releaseNotes"] = ["New feature", "<img onerror=alert(1)>", "Long note "*11, "Notes "*18]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"), args=["--no-sandbox"])
    p = browser.new_page(viewport={"width": 1920, "height": 1080})
    p.set_default_timeout(4500)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script("""
    window.calls=[];
    window.webOSServiceBridge=function(){
      this.call=function(url,body){
        var payload=JSON.parse(body);
        if(url.endsWith('/install')){calls.push(payload);window.installer=this;return}
        if(url.endsWith('/launch')){calls.push(payload);return}
        var d={media:[{title:{english:'Test'},id:1,format:'TV',genres:[]}],pageInfo:{}};
        this.onservicecallback(JSON.stringify(payload.action==='list'?{result:d}:{problem:'offline'}));
      };
    };
    """)
    p.route("https://**/*", lambda r:r.abort())
    p.route("https://trunten.github.io/lg-anime/apps.json",lambda r:r.fulfill(json=feed,headers={"Access-Control-Allow-Origin":"*"}) if feed else r.abort())
    key=p.keyboard.press
    def click(name):
        p.get_by_role("button",name=name,exact=True).click()
    def expect(s):
        p.locator("#updates").get_by_text(s,exact=False).first.wait_for()
    release(future)
    p.goto(Path("app/index.html").resolve().as_uri())
    expect("New feature")
    assert p.locator("#updates img").count()==0
    assert p.locator("#updates section").evaluate("e=>e.getBoundingClientRect().bottom<1080 && e.getBoundingClientRect().top>0")
    assert p.locator("#updates button").evaluate_all("a=>a.every(b=>b.offsetTop===a[0].offsetTop)")
    key("Enter")
    assert p.evaluate("calls.length===0 && !document.querySelector('#updates')")
    click("Diagnostics")
    click("Release notes")
    expect("What’s new")
    key("Escape")
    click("Check for updates")
    expect("New feature")
    key("ArrowLeft")
    key("Enter")
    key("Enter")
    assert p.evaluate("calls")==[dict(id=row["id"],subscribe=True,ipkUrl=manifest["ipkUrl"],ipkHash=manifest["ipkHash"]["sha256"])]
    p.evaluate("installer.onservicecallback(JSON.stringify({statusText:'Downloading',progress:42}))")
    expect("42%")
    p.evaluate("installer.onservicecallback(JSON.stringify({returnValue:false,errorText:'Denied'}))")
    expect("Denied")
    click("Open Homebrew Channel")
    assert p.evaluate("calls[1].id")=="org.webosbrew.hbchannel"
    key("Escape")
    click("Check for updates")
    click("Install update")
    p.evaluate("installer.onservicecallback(JSON.stringify({finished:true}))")
    expect("Update installed")
    release(version)
    p.reload()
    click("Diagnostics")
    click("Check for updates")
    expect("up to date")
    key("Escape")
    release("0.0.1")
    click("Check for updates")
    expect("up to date")
    key("Escape")
    release(future)
    manifest["ipkUrl"]="https://example.org/file.ipk"
    click("Check for updates")
    expect("Couldn’t check")
    release(future)
    manifest["ipkHash"]["sha256"]="bad"
    click("Try again")
    expect("Couldn’t check")
    assert not p.evaluate("calls.length")
    feed.clear()
    click("Try again")
    expect("Couldn’t check")
    key("Escape")
    # Simulate playback starting before the launch check completes.
    feed["packages"]=[row]
    release(future)
    manifest["ipkHash"]["sha256"]="a"*64
    p.add_init_script("document.addEventListener('DOMContentLoaded',function(){playing=true; mode='detail'})")
    p.reload()
    p.wait_for_load_state("networkidle")
    assert p.locator("#updates").count()==0
    p.evaluate("playing=false;tab=0;home()")
    expect("New feature")
    assert not errors,errors
    print("Update UI, delayed prompt, validation, install, fallback and notes passed")
    browser.close()
