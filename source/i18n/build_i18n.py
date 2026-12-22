# Rebuilds ../../i18n.js from the translation files in this folder. Run: python3 build_i18n.py
import json,os
h=os.path.dirname(os.path.abspath(__file__));J=lambda f:json.load(open(os.path.join(h,f),encoding='utf-8'))
core=J('core_en.json');sv=J('sv_en.json');packs={}
for lg in ['hi','ar','bn','ne','si','sw']:
  p=J(lg+'.json');packs[lg]={'core':p['core'],'desc':p['desc']}
  if 'names' in p: packs[lg]['names']=p['names']
data={'core':core,'desc':[x[2] for x in sv],'names':[x[1] for x in sv],'keys':[x[0] for x in sv],'packs':packs,'country':J('country.json')}
out='window.I18N_DATA='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n'+open(os.path.join(h,'logic.js'),encoding='utf-8').read()
open(os.path.join(h,'..','..','i18n.js'),'w',encoding='utf-8').write(out);print('i18n.js written')
