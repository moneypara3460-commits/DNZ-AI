"""One bounded game task: research (optional), design, runtime tests, release readiness.
Only our deterministic generator is executed. Model output is validated data.
"""
import json, os, subprocess, tempfile, hashlib
from pathlib import Path
from project_builder import build

HERE=Path(__file__).resolve().parent
def make_game(prompt, designer=None, lookup=None):
    notes=[]
    if lookup:
        try:
            source=lookup("mobile game design") 
            if source:notes.append("Kamuya açık kaynak araştırması alındı; model talimatı olarak kullanılmadı.")
        except Exception:notes.append("Kaynak erişilemedi; doğrulanmış yerel oyun şablonu kullanıldı.")
    artifact=build(prompt,designer)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/"game.html";file.write_text(artifact["content"],encoding="utf-8")
        run=subprocess.run(["node",str(HERE/"game_runtime_test.mjs"),str(file)],capture_output=True,text=True,timeout=8,check=True,env={"PATH":os.environ.get("PATH","/usr/bin:/bin")})
        if "runtime: start, frame, bounds, collision and score passed" not in run.stdout:raise ValueError("test evidence missing")
        if hashlib.sha256(file.read_bytes()).hexdigest()!=artifact["sha256"]:raise ValueError("digest mismatch")
    artifact["verification"]="Node harness: start, frame, bounds, collision and scoring passed."
    artifact["stages"]=["design","generate","runtime_test","sha256","store_preflight"]
    artifact["research_notes"]=notes
    artifact["store_preflight"]={"status":"not_uploaded","title":artifact["title"],"description":"Dokunarak engellerden kaç ve puan topla.","missing":["unique app package and Play app registration","signed AAB for this exact project","Android device runtime test","developer account authorization","store declarations and screenshots"]}
    return artifact
if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("prompt");p.add_argument("output",type=Path);p.add_argument("--report",type=Path,required=True);a=p.parse_args()
    result=make_game(a.prompt)
    a.output.write_text(result["content"],encoding="utf-8")
    a.report.write_text(json.dumps({k:v for k,v in result.items() if k!="content"},ensure_ascii=False,indent=2),encoding="utf-8")
