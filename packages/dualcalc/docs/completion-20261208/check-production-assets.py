import hashlib,json,time,urllib.request
from pathlib import Path
root='https://dualcalc.vercel.app'
rows=[]
for path in ['/','/library','/library/eq-cubic-full','/library/date-shift','/studio','/guide','/export','/about']:
 with urllib.request.urlopen(root+path,timeout=30) as response:
  content=response.read(); status=response.status
 assert status==200 and b'<html' in content.lower(),path
 rows.append({'path':path,'status':status})
photos=[]
for filename,expected in [('fx-3650PII-face.png','a16b34ca13135b8b7280b8ea25418f5673f0c502365832619da7f69ffa66469c'),('fx-50FHII-face.png','330ea99394aac32a38209de64fdba8b627cd23d4b70d8a2b6d3d1e08db65a077')]:
 with urllib.request.urlopen(root+'/models/'+filename,timeout=30) as response:actual=hashlib.sha256(response.read()).hexdigest()
 assert actual==expected,filename
 photos.append({'file':filename,'sha256':actual,'originalUnchanged':True})
result={'url':root,'routes':rows,'photos':photos,'verifiedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
Path('/home/ubuntu/DualCalc-completion-20261208/production-assets.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2),flush=True)
