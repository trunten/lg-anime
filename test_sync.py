"""Offline tests against extracted IPK app and WGT. Playwright, Pillow and zxing-cpp."""
import os, io, json, sys, tempfile, zipfile
from urllib.parse import urlparse,parse_qs
from pathlib import Path
import zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
site='https://trunten.github.io/lg-anime/login/'
fake="test-only."+"a"*800
media=lambda i:dict(id=i,title=dict(english='Title '+str(i)),episodes=4,genres=[],isAdult=False)
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    with zipfile.ZipFile(root/'samsung'/json.loads((root/'samsung/latest.json').read_text())['file']) as z:z.extractall(folder)
    b=pw.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),args=['--no-sandbox'])
    for base in [Path(sys.argv[1]),Path(folder)]:
        errors=[]
        ctx=b.new_context(viewport={'width':1920,'height':1080})
        ctx.set_default_timeout(6500)
        p=ctx.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route("http**://**/*",lambda r:r.abort())
        p.goto((base/'index.html').resolve().as_uri())
        def click(s):p.get_by_role('button',name=s,exact=True).click()
        def wait(s):p.wait_for_function('()=>'+s)
        p.evaluate("""() => {
          window.online=true;window.writeCount=0;window.box=null;window.deletes=0;
          window.show=i=>({id:i,title:{english:'Title '+i},episodes:4,genres:[],isAdult:false});
          window.server={1:{mediaId:1,id:81,status:'CURRENT',progress:1,score:70,updatedAt:120,media:show(1)}};
          library[3]={saved:true,m:show(3)};account.persist();
          window.serviceCall=(a,cb)=>setTimeout(()=>{
            if(a.action==='pair'){
              if(a.op==='open')window.slot=a.slot;
              if(a.op==='close')window.closedSlot=a.slot;
              return cb(null,{ok:true,payload:box});
            }
            if(a.action==='list')return cb(null,{pageInfo:{},media:[show(1),show(2),show(3)]});
            if(a.action!=='account'||!online)return cb('offline');
            if(a.auth!==window.testToken)throw Error('invalid token');
            let d={},v=a.variables;
            if(a.query.includes('KomaViewer'))d.Viewer={name:'Test account',id:9};
            else if(a.query.includes('KomaList'))d.Page={pageInfo:{hasNextPage:false},mediaList:Object.values(server)};
            else if(a.query.includes('KomaSave')){
              writeCount++;
              let r=server[v.media]||{id:80+v.media,mediaId:v.media,media:show(v.media),progress:0,score:0,updatedAt:100};
              for(let f of ['score','status','progress'])if(f in v)r[f]=v[f];
              r.updatedAt++;d.SaveMediaListEntry=server[v.media]=r;
            }else if(a.query.includes('KomaRemove')){
              deletes++;delete server[v.id-80];d.DeleteMediaListEntry={deleted:true};
            }else throw Error('unknown query');
            cb(null,JSON.parse(JSON.stringify({data:d})));
          },20)
        }""")
        p.evaluate("token=>window.testToken=token",fake)
        click('AniList');click('Sign in with QR')
        image=Image.open(io.BytesIO(p.locator('#accountQR').screenshot()))
        url=zxingcpp.read_barcode(image).text
        assert url.startswith(site+'#pair=')
        phone=ctx.new_page()
        phone.on('pageerror',lambda e:errors.append(str(e)))
        def intercept(r):
            u=r.request.url
            if u.startswith(site):
                name=urlparse(u).path.split('/')[-1] or 'index.html'
                return r.fulfill(path=root/'login'/name)
            if u.startswith('https://anilist.co/api/'):
                args=parse_qs(urlparse(u).query)
                assert args['client_id']==['62123'] and args['response_type']==['token']
                return r.fulfill(content_type='text/html',body='<script>location.replace('+json.dumps(site+'#access_token='+fake+'&state='+args['state'][0])+')</script>')
            if u.endswith('/send'):
                headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type'}
                if r.request.method=='OPTIONS':return r.fulfill(headers=headers)
                d=r.request.post_data_json
                assert fake not in str(d) and set(d)=={'slot','payload'}
                assert d['slot']==p.evaluate('slot')
                p.evaluate('x=>window.box=x',d['payload'])
                return r.fulfill(headers=headers,json={'ok':True})
            return r.abort()
        phone.route('**/*',intercept)
        phone.goto(url)
        assert phone.locator('#code').inner_text()==p.locator('#accountPanel strong').inner_text()
        phone.locator('#go').click()
        phone.get_by_text('Finish on your TV').wait_for()
        click('Connect')
        wait("library[1] && library[1].entry===81 && closedSlot===slot")
        assert not p.evaluate('writeCount')
        click('Import local list');click('Import')
        wait("server[3] && !library[3].pending")
        click("My list")
        p.get_by_label("Title 1",exact=True).click()
        assert p.evaluate("ep===2")
        p.evaluate("account.finished()")
        wait("server[1].progress===2 && !library[1].pending")
        p.evaluate("ep=4;account.finished()")
        wait("server[1].status==='COMPLETED' && !library[1].pending")
        click('✓ Saved');click('8')
        wait("server[1].score===80")
        click('Trending');p.get_by_label('Title 2',exact=True).click()
        p.evaluate("online=false")
        click('+ My list')
        wait("library[2].pending && JSON.parse(localStorage['anilist.list.9'])[2].pending")
        p.wait_for_timeout(120)
        p.evaluate("online=true")
        click("My list")
        wait("server[2] && server[2].status==='PLANNING' && !library[2].pending")
        p.evaluate("server[2].status='PAUSED';server[2].score=50;server[2].updatedAt++")
        click("My list")
        wait("library[2].score===50")
        click('All statuses');click('Paused')
        assert p.locator('.card').count()==1
        p.locator('.card').click();click('✓ Saved');click("Remove from list");click("Cancel")
        assert not p.evaluate('deletes')
        click('✓ Saved');click("Remove from list");click('Confirm removal')
        wait("deletes===1 && !library[2]")
        p.evaluate("server[1].updatedAt++;server[1].progress=3;server[1].status='CURRENT'")
        click("My list");wait("library[1].progress===3")
        click('Paused');click('All statuses')
        assert 'Next E4' in p.get_by_label('Title 1',exact=True).inner_text()
        p.get_by_label('Title 1',exact=True).click()
        p.evaluate('online=false')
        click('✓ Saved');click('Remove from list');click('Confirm removal')
        p.wait_for_timeout(100)
        p.evaluate("online=true;server[1].updatedAt++;server[1].score=90")
        click('My list');wait('library[1].score===90&&!library[1].pending')
        assert p.evaluate('deletes===1')
        p.evaluate('delete server[1]')
        click('My list');wait('!library[1]')
        click('AniList');click('Sign out');click('Sign out now')
        assert p.evaluate("!account.active()&&!localStorage['anilist.session']&&!localStorage['anilist.list.9']&&library[3].saved")
        assert not errors,errors
        ctx.close()
        print(base,'passed QR decoding, OAuth callback, encrypted pairing, import, progress, rating, offline queue, filters, removal and logout')
    b.close()
