"""Build a standalone Tizen widget from the shared Koma interface."""
from pathlib import Path
import json, subprocess, tempfile, shutil, zipfile, hashlib
from xml.etree import ElementTree as ET

here=Path(__file__).resolve().parent
root=here.parent
app=root/'app'
release=json.loads((here/'latest.json').read_text())
assert ET.parse(here/'config.xml').getroot().attrib['version']==release['version']
dest=here/release['file']
def section(source,start,end,new):
    assert source.count(start)==1,start
    a=source.index(start)
    return source[:a]+new+source[source.index(end,a):]

with tempfile.TemporaryDirectory() as folder:
    out=Path(folder)
    (out/'service').mkdir()
    for name in ['config.xml','runtime.js']:
        shutil.copy(here/name,out/name)
    for name in ['Koma-LICENSE.txt','check.mp4','browser.js','sources.js','startup.js','account.js','qrcode.js','nacl.min.js']:
        shutil.copy(app/name,out/name)
    subprocess.run(['convert',str(app/'large.png'),'-resize','117x117','-depth','8',str(out/'icon.png')],check=True)
    shutil.copy(here/'service.js',out/'service/index.js')
    shutil.copytree(root/'service/providers',out/'service/providers')
    for name in ['core.js','roots.json']:
        shutil.copy(root/'service'/name,out/'service'/name)

    html=(app/'index.html').read_text().replace('<title>', '<meta name="viewport" content="width=1920" /><title>')
    html=html.replace('</style>', """
      body.using-av, body.using-av #screen {background:transparent}
      body.using-av main {visibility:hidden}
      #av {display:none;position:absolute;top:0;left:0;width:1920px;height:1080px}
      #bar,#caption {z-index:3}
      #test {font-size:25px}
    </style>""").replace('<video id="v"', '<object id="av" type="application/avplayer"></object><video id="v"')
    # Samsung APIs are optional. Load before the startup guard so HTML playback remains usable.
    html=html.replace('<script src="startup.js">','<script src="$WEBAPIS/webapis/webapis.js"></script><script src="startup.js">')
    html=html.replace('<script src="browser.js">','<script src="runtime.js"></script><script src="browser.js">')
    (out/'index.html').write_text(html)
    (out/'release.js').write_text('var komaRelease='+json.dumps(release)+';')

    tv=(app/'tv.js').read_text()
    tv=section(tv,'function serviceCall(', 'function fitTitle(', '''function serviceCall(p, cb) {
  var token = seq;
  samsung.call(p, function(err,d){if (token===seq || p.action==="updates" || p.action==="providers" || p.action==="account" || p.action==="pair") cb(err,d);});
}
''')
    tv=tv.replace('video = $("v")','video = samsung.player($("v"))')
    tv=tv.replace('k === 461 ||','k === 10009 || k === 461 ||').replace('k === 32 ||','k === 10252 || k === 32 ||')
    tv=tv.replace('if (e.keyCode === 13) {','if (e.keyCode === 13 || e.keyCode === 65376) {')
    tv=tv.replace('navigator.userAgent.slice(0, 115)','samsung.details()')
    tv=section(tv,'    "Native HLS   "', '      "    •    Storage', '    samsung.status() +\n')
    tv=section(tv,'  if (window.webOS &&','function move(k)', '  samsung.exit();\n}\n')
    tv=section(tv,'  record(\n    (clip ? "MP4"', '  hideBar();', '''  record((clip?"MP4":"HLS") + (video.videoWidth ? " • HTML "+video.videoWidth+" × "+video.videoHeight : " • AVPlay started"));
''')
    (out/'tv.js').write_text(tv)

    updates=(app/'updates.js').read_text()
    updates=section(updates,'  function parse(data)', '  function select(i)',r'''  function parse(data) {
    if(!/^\d+\.\d+\.\d+$/.test(data.version) || !Array.isArray(data.notes)) throw Error("Invalid feed");
    return data;
  }
''')
    updates=section(updates,'  function openChannel()', '  function notify()', '''  function offer(m) {
    pending = null;
    show("Koma TV v"+m.version+" is available",m.notes,
      "Download the Samsung widget from github.com/trunten/lg-anime and upload it through TV-Store.");
    button("Remind me later", close);
    button("Open TV-Store", openStore);
  }
  function openStore() {
    function fail(){ status.textContent="Open Apps2Samsung TV-Store from Apps."; }
    try { tizen.application.launch("A2STVStore.Store",function(){},fail); } catch(e){fail();}
  }
''')
    updates=section(updates,'    if (installed) {','    manual = requested;', '')
    updates=updates.replace('Open Homebrew Channel", openChannel','Open TV-Store", openStore').replace('Homebrew Channel','TV-Store').replace('lg-anime/apps.json','lg-anime/samsung/latest.json').replace('k === 461','k === 10009 || k === 461')
    updates=updates.replace(', id = "org.koma.uj"','').replace(', timer, installBridge, launcher','').replace(', installed = false','')
    assert 'hbchannel' not in updates and 'webOS' not in tv
    (out/'updates.js').write_text(updates)
    with zipfile.ZipFile(dest,'w',compression=zipfile.ZIP_DEFLATED) as package:
        for f in sorted(out.rglob('*')):
            if f.is_file(): package.writestr(str(f.relative_to(out)),f.read_bytes())
print(dest.name,hashlib.sha256(dest.read_bytes()).hexdigest())
