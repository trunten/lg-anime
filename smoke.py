from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1920,'height':1080})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://**/*',lambda r:r.abort())
 p.add_init_script('''window.webOSServiceBridge=function(){this.call=function(_,request){
 var a=JSON.parse(request),d={media:Array.from({length:12},function(_,i){return {title:{english:'Series '+i,romaji:'Title'},id:i+1,episodes:4,genres:['Drama'],format:'TV',description:'Description'}}),pageInfo:{hasNextPage:true}};
 this.onservicecallback(JSON.stringify({result:a.action==='list'?d:[{url:'check.mp4'}]}))}}''')
 p.goto((Path('app/index.html').resolve()).as_uri())
 # Allow only the packaged test clip in this isolated test.
 p.evaluate("browserCore.providers.xanime.safe = url => url === 'check.mp4'")
 k=p.keyboard.press
 assert p.locator('.card').count()==12
 assert p.locator("#fullTitle").inner_text()=="Series 0"
 k("ArrowRight"); assert p.locator("#fullTitle").inner_text()=="Series 1"; k("ArrowLeft")
 k('ArrowRight');k('ArrowDown');k('Enter')
 assert p.locator('h1').inner_text()=='Series 7'
 k('Enter');p.wait_for_function('video.currentTime>0.1',timeout=6000)
 assert not p.locator('#bar').is_visible()
 k('Enter')
 assert p.locator('#bar').is_visible() and p.evaluate('video.paused')
 now=p.evaluate('video.currentTime')
 k('ArrowRight')
 assert p.evaluate('video.currentTime')==now and p.locator('#seekTime').inner_text()=='0:10'
 k('Escape')
 assert p.evaluate('video.currentTime')==now and not p.locator('#seekTime').is_visible()
 k('ArrowRight');k('Enter')
 assert p.evaluate('video.paused && video.currentTime===10') and p.locator('#bar').is_visible()
 k('Enter')
 assert not p.locator('#bar').is_visible()
 k('ArrowLeft'); k('Escape')
 assert p.evaluate('playing && video.currentTime>9') and not p.locator('#bar').is_visible()
 k('Escape')
 assert 'Resume' in p.locator('.sel').inner_text()
 p.get_by_text('+ My list').click();p.reload();p.evaluate("browserCore.providers.xanime.safe = url => url === 'check.mp4'");p.get_by_text('My list' ,exact=True).click()
 assert p.locator('.card').count()==1
 p.get_by_text('Diagnostics').click();k('Enter')
 p.wait_for_function('video.currentTime>0.1',timeout=5000)
 k('Escape');p.get_by_text('Check connections').click()
 assert 'link(s)' in p.locator('#test').inner_text()
 p.get_by_text('Search',exact=True).click();k('Enter');p.keyboard.type('Bebop');k('Enter')
 assert 'Bebop' in p.locator('h1').inner_text()
 print('Remote, library, resume, local playback, diagnostics and search OK',errors)
 assert not errors
 b.close()
