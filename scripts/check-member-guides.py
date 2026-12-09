# Read-only integration regression: run after lovable auth-session --json --self.
# The temporary Guides enablement is a browser response mock, never a setting write.
import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
ROOT=Path(__file__).resolve().parents[1]
env=dict(re.findall(r'^([A-Z_]+)=["\x27]?(.*?)["\x27]?$',(ROOT/'.env').read_text(),re.M))
url=env['VITE_SUPABASE_URL']+'/rest/v1/'
key=env['VITE_SUPABASE_PUBLISHABLE_KEY']
slug='adoptez-l-energie-solaire-guide-ultime-sur-les-panneaux-photovoltaiques-et-les-aides-gouvernementales'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  anon=await browser.new_context(viewport={'width':1280,'height':1800})
  async def enable_guides(route):
   response=await route.fetch()
   data=await response.json()
   rows=data if isinstance(data,list) else [data]
   for row in rows:
    if isinstance(row,dict) and isinstance(row.get('value'),dict):row['value']['guidesModuleEnabled']=True
   await route.fulfill(response=response,json=data)
  await anon.route(re.compile(r'/rest/v1/site_settings\?.*key=eq[.]header_footer'),enable_guides)
  page=await anon.new_page()
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  try:
   await page.goto('http://localhost:8080/guide/'+slug,wait_until='domcontentloaded')
   await expect(page.get_by_role('heading',name='Contenu réservé aux membres',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name="S'inscrire gratuitement",exact=True)).to_be_visible()
   await page.screenshot(path='/tmp/browser/member-guides/preview.png')
   r=await anon.request.get(url+'posts?select=content&slug=eq.'+slug,headers={'apikey':key,'Authorization':'Bearer '+key})
   assert r.status==200 and await r.json()==[], 'Anonymous base table exposed member row'
   r=await anon.request.get(url+'public_posts?select=content,faq,tldr&slug=eq.'+slug,headers={'apikey':key,'Authorization':'Bearer '+key})
   assert r.status==200
   teaser=(await r.json())[0]
   assert 0<len(teaser['content'])<=2500 and teaser['faq'] is None and teaser['tldr'] is None
   print('PASS: anonymous base table hides member row; public guide contains bounded preview without FAQ/TLDR')
   print('PASS: visitor sees guide beginning and unchanged membership overlay')
   signed=await signed_in_context(browser,viewport={'width':1280,'height':1800})
   await signed.route(re.compile(r'/rest/v1/site_settings\?.*key=eq[.]header_footer'),enable_guides)
   member=await signed.new_page()
   member.on('pageerror',lambda e:print('PAGEERROR',e))
   full=[]
   async def capture(response):
    if '/rest/v1/public_posts?' in response.url and 'slug=eq.' in response.url:
     data=await response.json()
     if data:full.append(data[0]['content'])
   member.on('response',capture)
   await member.goto('http://localhost:8080/guide/'+slug,wait_until='domcontentloaded')
   await expect(member.get_by_role('heading',name="Adoptez l'énergie solaire : Guide ultime sur les panneaux photovoltaïques et les aides gouvernementales",exact=True)).to_be_visible()
   await expect(member.get_by_role('heading',name='Contenu réservé aux membres',exact=True)).to_have_count(0)
   assert full and len(full[0])>len(teaser['content']) and full[0].startswith(teaser['content'])
   print('PASS: member receives original full content; anonymous preview is exact beginning')
   await member.screenshot(path='/tmp/browser/member-guides/member.png')
  except Exception:
   print(await page.locator('body').aria_snapshot())
   await page.screenshot(path='/tmp/browser/member-guides/failure.png')
   raise
  await browser.close()
asyncio.run(main())
