"""Model-designed declarative calculators: no model-supplied executable source."""
import hashlib,html,json,os,re,subprocess,tempfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
OPS={"sum","difference","product","average","ratio"}
def validate(spec):
    if not isinstance(spec,dict) or set(spec)!={"title","labels","operation","unit"}:raise ValueError("invalid schema")
    def label(x,maxlen):
        return isinstance(x,str) and 1<=len(x)<=maxlen and all(c.isalnum() or c in " -_.()%₺€$/" for c in x)
    labels=spec["labels"]
    if not label(spec["title"],50) or not isinstance(labels,list) or not 2<=len(labels)<=5 or not all(label(x,35) for x in labels):raise ValueError("invalid fields")
    if spec["operation"] not in OPS or (spec["operation"] in ("ratio","difference") and len(labels)!=2):raise ValueError("invalid operation")
    if not isinstance(spec["unit"],str) or (spec["unit"] and not label(spec["unit"],12)):raise ValueError("invalid unit")
    return spec
def fallback(prompt):
    p=prompt.lower()
    if "bütçe" in p or "gelir" in p:return {"title":"Bütçe Hesabı","labels":["Gelir","Gider"],"operation":"difference","unit":"₺"}
    if "ortalama" in p:return {"title":"Ortalama Hesabı","labels":["Değer 1","Değer 2","Değer 3"],"operation":"average","unit":""}
    if "alan" in p:return {"title":"Dikdörtgen Alanı","labels":["Uzunluk","Genişlik"],"operation":"product","unit":"m2"}
    return {"title":"Toplam Hesabı","labels":["Değer 1","Değer 2"],"operation":"sum","unit":""}
SCRIPT="""function calculate(values,op){
 if(!Array.isArray(values)||values.length<2||values.length>5||values.some(v=>!Number.isFinite(v)))return null;
 let r=null;
 if(op==="sum")r=values.reduce((a,b)=>a+b,0);
 if(op==="difference"&&values.length===2)r=values[0]-values[1];
 if(op==="product")r=values.reduce((a,b)=>a*b,1);
 if(op==="average")r=values.reduce((a,b)=>a+b,0)/values.length;
 if(op==="ratio"&&values.length===2&&values[1]!==0)r=values[0]/values[1];
 return Number.isFinite(r)?r:null;
}
document.querySelector("#go").onclick=()=>{
 const values=Array.from(document.querySelectorAll("input")).map(n=>n.value.trim()===""?NaN:Number(n.value));
 const result=calculate(values,document.querySelector("#go").dataset.op);
 document.querySelector("#result").textContent=result===null?"Geçersiz işlem":String(Math.round(result*1e6)/1e6);
};"""
def render(spec):
    spec=validate(spec)
    title=html.escape(spec["title"])
    fields="".join(f'<label for="v{i}">{html.escape(label)}</label><input id="v{i}" type="number" step="any">' for i,label in enumerate(spec["labels"]))
    return ('<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; form-action \'none\'; base-uri \'none\'">'
    f'<title>{title}</title><style>body{{font:18px system-ui;background:#101827;color:white;padding:20px}}main{{max-width:540px;margin:auto;display:grid;gap:12px}}input,button{{font:inherit;padding:12px;border-radius:8px}}output{{font-size:24px}}</style>'
    f'<main><h1>{title}</h1>{fields}<button id="go" data-op="{spec["operation"]}">Hesapla</button><output id="result" aria-live="polite"></output><span>{html.escape(spec["unit"])}</span></main><script>{SCRIPT}</script></html>')
def make_app(prompt,designer=None):
    spec=fallback(prompt);source="fixed_fallback"
    if designer:
        try:
            spec=validate(json.loads(designer(prompt)));source="validated_model_design"
        except Exception:pass
    content=render(spec)
    digest=hashlib.sha256(content.encode()).hexdigest()
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/"app.html";p.write_text(content,encoding="utf-8")
        run=subprocess.run(["node",str(HERE/"app_runtime_test.mjs"),str(p),spec["operation"],str(len(spec["labels"]))],capture_output=True,text=True,check=True,timeout=8,env={"PATH":os.environ.get("PATH","/usr/bin:/bin")})
        if "DNZ_APP_RUNTIME_OK" not in run.stdout or hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise ValueError("test proof missing")
    return {"format":"dnz-app-v1","name":"dnz-app.html","title":spec["title"],"content":content,"sha256":digest,"design_source":source,"stages":["validated_spec","runtime_test","sha256"],"device_test":"not verified","published":False}
