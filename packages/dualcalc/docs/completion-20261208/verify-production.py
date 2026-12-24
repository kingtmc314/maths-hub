import json,time,sys,subprocess,urllib.request
from pathlib import Path
expected=sys.argv[1] if len(sys.argv)>1 else subprocess.check_output(['git','rev-parse','HEAD'],cwd='/home/ubuntu/dualcalc',text=True).strip()
url='https://dualcalc.vercel.app/build-info.json'
for attempt in range(40):
 try:
  req=urllib.request.Request(url+'?verify='+expected+'&n='+str(attempt),headers={'Cache-Control':'no-cache'})
  with urllib.request.urlopen(req,timeout=20) as response:info=json.load(response)
  print('Production commit:',info.get('commit'),flush=True)
  if info.get('commit')==expected:
   result={'url':url,'expected':expected,'served':info,'matched':True,'verifiedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
   Path('/home/ubuntu/DualCalc-completion-20261208/production-version.json').write_text(json.dumps(result,indent=2)+'\n')
   print('VERIFIED exact pushed SHA is served by Vercel',flush=True);sys.exit(0)
 except Exception as e:print('Awaiting production:',type(e).__name__,str(e)[:160],flush=True)
 time.sleep(15)
print('FAIL: production SHA not matched within bounded wait',flush=True);sys.exit(1)
