"""Bounded game designer. A model may suggest data, never executable code."""
import hashlib, html, json, re
from pathlib import Path
THEMES={"space":("#67e8f9","#0b1228"),"horror":("#fb7185","#160a14"),"neon":("#a78bfa","#101029")}
def spec(raw):
    if not isinstance(raw,dict) or set(raw)!={"title","theme","speed","spawn"}:raise ValueError("invalid design keys")
    title,theme,speed,spawn=(raw[k] for k in ("title","theme","speed","spawn"))
    if not isinstance(title,str) or not 3<=len(title)<=50 or not re.fullmatch(r"[\w .!?'-]+",title) or not isinstance(theme,str) or theme not in THEMES:raise ValueError("invalid design")
    if type(speed) is not int or not 2<=speed<=6 or type(spawn) is not int or not 15<=spawn<=65:raise ValueError("invalid game bounds")
    return raw
def default_design(prompt):
    q=prompt.lower()
    theme="horror" if any(s in q for s in ("korku","gerilim","karanlık")) else "space" if any(s in q for s in ("uzay","galaksi")) else "neon"
    return {"title":{"horror":"Karanlık Koridor","space":"Galaksi Kaçışı","neon":"DNZ Neon Kaçış"}[theme],"theme":theme,"speed":4 if theme=="horror" else 3,"spawn":35}
def design(prompt,model=None):
    if model:
        error=""
        for attempt in range(2):
            try:
                raw=model(prompt,error)
                return spec(json.loads(raw)),"model_verified"
            except Exception:error="Previous design invalid. Return only valid JSON, exact keys and bounded values."
    return spec(default_design(prompt)),"template_fallback" if model else "local_template"
def render(config):
    s=spec(config)
    accent,bg=THEMES[s["theme"]]
    title=html.escape(s["title"])
    return """<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'"><title>"""+title+"""</title><style>body{margin:0;background:"""+bg+""";color:#fff;font:18px system-ui;text-align:center}canvas{width:min(96vw,420px);touch-action:none;background:#070b18;border-radius:12px}button{background:"""+accent+""";border:0;padding:12px 24px;border-radius:8px}</style><h1>"""+title+"""</h1><p>Engellerden kaç ve yıldızları topla.</p><canvas width="360" height="480"></canvas><p id="score">Puan: 0</p><button id="start">Başlat</button><script>
const rules={speed:"""+str(s["speed"])+""",spawn:"""+str(s["spawn"])+"""};
function startGame(){return {x:180,items:[],score:0,t:0,active:true};}
function stepGame(state,target,random){
 if(!state.active)return state;
 state.x=Math.max(15,Math.min(345,target));state.t++;
 if(state.t%rules.spawn===0)state.items.push({x:15+random()*330,y:-12,good:random()<.25});
 for(const a of state.items){a.y+=rules.speed+Math.min(5,state.t/1000);if(Math.abs(a.x-state.x)<23&&Math.abs(a.y-430)<24){if(a.good){state.score+=100;a.y=600}else state.active=false}}
 state.items=state.items.filter(a=>a.y<500);state.score++;
 return state;
}
(function(){const c=document.querySelector('canvas'),g=c.getContext('2d'),score=document.querySelector('#score');let target=180,state=startGame();state.active=false;
 document.querySelector('#start').onclick=()=>{state=startGame();target=180};
 c.onpointerdown=c.onpointermove=e=>{if(e.buttons||e.pointerType==='touch'||e.type==='pointerdown'){const r=c.getBoundingClientRect();target=(e.clientX-r.left)*360/r.width}};
 window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')target-=30;if(e.key==='ArrowRight')target+=30;if(e.key==='Enter'){state=startGame();target=180}});
 function frame(){stepGame(state,target,Math.random);g.fillStyle='#070b18';g.fillRect(0,0,360,480);for(const a of state.items){g.fillStyle=a.good?'#facc15':'#f43f5e';g.beginPath();g.arc(a.x,a.y,a.good?9:15,0,2*Math.PI);g.fill()}g.fillStyle='"""+accent+"""';g.fillRect(state.x-12,418,24,24);score.textContent='Puan: '+Math.floor(state.score/10)+(state.active?'':' • Başlat / tekrar oyna');requestAnimationFrame(frame)}requestAnimationFrame(frame);
})();
</script></html>"""
def build(prompt,model=None):
    config,source=design(prompt,model)
    body=render(config)
    if len(body.encode())>16000 or body.count("<script>")!=1 or "<script src" in body:raise ValueError("template check failed")
    return {"format":"dnz-game-v1","name":"dnz-game.html","content":body,"sha256":hashlib.sha256(body.encode()).hexdigest(),"title":config["title"],"design_source":source,"verification":"validated design and deterministic template; generated game not executed on this device"}
if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("prompt");p.add_argument("output",type=Path);a=p.parse_args()
    result=build(a.prompt);a.output.write_text(result["content"],encoding="utf-8")
    print(json.dumps({k:v for k,v in result.items() if k!="content"},ensure_ascii=False))
