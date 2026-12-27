import json,math,re,html
THEMES={"ocean":"#075985","forest":"#166534","sunset":"#9a3412","graphite":"#374151","violet":"#6d28d9"}
OPS={"add","sub","mul","div","min","max"}
def text(v,n):
    return isinstance(v,str) and 1<=len(v)<=n and all(c.isalnum() or c in " -_.,:!?()%₺€$/+" for c in v)
def validate(s):
    if not isinstance(s,dict) or set(s)!={"title","subtitle","theme","fields","results"}:raise ValueError("schema")
    if not text(s["title"],40) or not text(s["subtitle"],100) or s["theme"] not in THEMES:raise ValueError("layout")
    if not isinstance(s["fields"],list) or not 1<=len(s["fields"])<=6 or not isinstance(s["results"],list) or not 1<=len(s["results"])<=4:raise ValueError("count")
    ids=set()
    for f in s["fields"]:
        if not isinstance(f,dict) or set(f)!={"id","label"} or not isinstance(f["id"],str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,15}",f["id"]) or f["id"] in ids or f["id"]=="go" or re.fullmatch(r"out[0-3]",f["id"]) or not text(f["label"],35):raise ValueError("field")
        ids.add(f["id"])
    def expr(e,d=0):
        if d>5 or not isinstance(e,dict):raise ValueError("expression")
        if set(e)=={"field"} and isinstance(e["field"],str) and e["field"] in ids:return
        if set(e)=={"number"} and type(e["number"]) in (int,float) and abs(e["number"])<=1000000:return
        if set(e)=={"op","left","right"} and e["op"] in OPS:
            expr(e["left"],d+1);expr(e["right"],d+1);return
        raise ValueError("expression")
    for r in s["results"]:
        if not isinstance(r,dict) or set(r)!={"label","unit","expr"} or not text(r["label"],35) or not isinstance(r["unit"],str) or (r["unit"] and not text(r["unit"],12)):raise ValueError("result")
        expr(r["expr"])
    if len(json.dumps(s,ensure_ascii=False).encode())>12000:raise ValueError("size")
    return s
SCRIPT="""function evaluate(e,v,d=0){
 if(d>5)throw Error('depth');let x;
 if(Object.prototype.hasOwnProperty.call(e,'field'))x=v[e.field];
 else if(Object.prototype.hasOwnProperty.call(e,'number'))x=e.number;
 else {const a=evaluate(e.left,v,d+1),b=evaluate(e.right,v,d+1);
 switch(e.op){case 'add':x=a+b;break;case 'sub':x=a-b;break;case 'mul':x=a*b;break;case 'div':if(b===0)throw Error('zero');x=a/b;break;case 'min':x=Math.min(a,b);break;case 'max':x=Math.max(a,b);break;default:throw Error('op');}}
 if(!Number.isFinite(x)||Math.abs(x)>1e15)throw Error('range');return x;
}
function calculate(){try{const v=Object.create(null);
 for(const f of spec.fields){const raw=document.getElementById(f.id).value.trim().replace(',','.');if(!raw)throw Error('blank');const n=Number(raw);if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error('range');v[f.id]=n;}
 const out=spec.results.map(r=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:6}).format(evaluate(r.expr,v))+' '+r.unit);
 out.forEach((x,i)=>document.getElementById('out'+i).textContent=x.trim());
 }catch(e){spec.results.forEach((r,i)=>document.getElementById('out'+i).textContent='Geçersiz işlem');}}
document.getElementById('go').onclick=calculate;
"""
def render(s):
    s=validate(s); esc=html.escape
    # JSON is data only; text fields exclude HTML metacharacters.
    data=json.dumps(s,ensure_ascii=True).replace("<","\\u003c")
    fields="".join('<label for="'+f["id"]+'">'+esc(f["label"])+'</label><input id="'+f["id"]+'" type="text" inputmode="decimal" autocomplete="off" placeholder="0">' for f in s["fields"])
    results="".join('<section><small>'+esc(r["label"])+'</small><output id="out'+str(i)+'" aria-live="polite">—</output></section>' for i,r in enumerate(s["results"]))
    return '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; form-action \'none\'; base-uri \'none\'"><title>'+esc(s["title"])+'</title><style>body{font:16px system-ui;background:#f4f6f9;color:#1e293b;margin:0;padding:32px 20px}main{max-width:500px;margin:auto;display:grid;gap:10px}h1{color:'+THEMES[s["theme"]]+';margin:0;font-size:30px}p,small{color:#475569}input,button{font:inherit;padding:14px;border:1px solid #ccd5df;border-radius:12px}button{background:'+THEMES[s["theme"]]+';color:white;border:0;font-weight:600;margin:12px 0}section{background:white;border-radius:14px;padding:16px}output{display:block;font-size:27px;font-weight:700;color:'+THEMES[s["theme"]]+'}</style><main><h1>'+esc(s["title"])+'</h1><p>'+esc(s["subtitle"])+'</p>'+fields+'<button id="go">Hesapla</button>'+results+'<small>DNZ Builder · Çevrimdışı test uygulaması</small></main><script>const spec='+data+';\n'+SCRIPT+'</script></html>'
