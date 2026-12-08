from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def inline(name,lab=None):
 s=(root/name).read_text().replace('<link rel="stylesheet" href="style.css">',"<style>"+(root/"style.css").read_text()+"</style>")
 for f in ["catalog.js","labs.js"]:
  js=(root/f).read_text()
  if f=="labs.js" and lab: js=js.replace("new URLSearchParams(location.search).get('id')||'arm'",repr(lab))
  s=s.replace(f'<script src="{f}"></script>',"<script>"+js+"</script>")
 return s
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); page=b.new_page(viewport={'width':1440,'height':900}); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 base='file:///mnt/data/cavedu-playground/'
 page.set_content(inline('index.html'));page.wait_for_timeout(300);print('cards',page.locator('.tile').count());page.screenshot(path='cavedu-playground-preview.png',full_page=True)
 for lab in ['arm','slam','fleet','learn','data','drive','human','drone','gap','factory']:
  page.close();page=b.new_page(viewport={'width':1440,'height':900});page.on('pageerror',lambda e:errors.append(str(e)));n=len(errors);page.set_content(inline('lab.html',lab));page.wait_for_timeout(300);page.locator('#action').click();page.wait_for_timeout(100);page.locator('#toggle').click();page.locator('#reset').click();print(lab,page.locator('#metrics').inner_text().replace('\n',' | '), 'errors',errors[n:]);
  if lab=='arm':page.screenshot(path='cavedu-robot-lab-preview.png')
 b.close()
