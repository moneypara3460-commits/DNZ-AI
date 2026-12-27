"""Model-designed offline Android forms. No model-authored Java/JS or build scripts."""
import json,re,secrets
from urllib.error import HTTPError
from github_tool import config,status,request
from android_app_schema import validate
BASE="0aa9473992ea6c359b6ad4e5fa6d2237fcb03758"
BRANCH=r"dnz/app-[a-f0-9]{16}"
SHA=r"[a-f0-9]{40}"
def save_android_app(raw,send=request):
    spec=validate(json.loads(raw))
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    root="/repos/"+repo+"/git/"
    # Pin the reviewed workflow/renderer, rather than trusting a moving branch.
    meta=send("GET",root+"commits/"+BASE,token)
    if meta.get("sha")!=BASE:raise ValueError("base commit")
    tree=meta["tree"]["sha"]
    if not re.fullmatch(SHA,tree):raise ValueError("tree")
    name="dnz/app-"+secrets.token_hex(8)
    path="dnz-apps/"+name.split("/")[-1]+"/spec.json"
    new=send("POST",root+"trees",token,{"base_tree":tree,"tree":[{"path":path,"mode":"100644","type":"blob","content":json.dumps(spec,ensure_ascii=False,separators=(",",":"))}]})["sha"]
    if not re.fullmatch(SHA,new):raise ValueError("tree")
    commit=send("POST",root+"commits",token,{"message":"DNZ model-designed offline Android application","tree":new,"parents":[BASE]})["sha"]
    if not re.fullmatch(SHA,commit):raise ValueError("commit")
    created=send("POST",root+"refs",token,{"ref":"refs/heads/"+name,"sha":commit})
    if created.get("ref")!="refs/heads/"+name or created.get("object",{}).get("sha")!=commit:raise ValueError("ref mismatch")
    return {"branch":name,"commit":commit,"title":spec["title"],"build_status":"pending_ci","device_test":"not verified","published":False}
def android_status(branch,send=request):
    if not re.fullmatch(BRANCH,branch):raise ValueError("branch")
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    root="/repos/"+repo
    sha=send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]
    if not re.fullmatch(SHA,sha):raise ValueError("commit")
    out={"branch":branch,"commit":sha,"build_status":"not_found","device_test":"not verified","published":False}
    try:
        meta=send("GET",root+"/git/commits/"+sha,token)
        if meta.get("message")!="DNZ model-designed offline Android application" or [p.get("sha") for p in meta.get("parents",[])]!=[BASE]:return {**out,"build_status":"untrusted_source"}
        runs=send("GET",root+"/actions/workflows/dnz-native-app.yml/runs?event=push&head_sha="+sha+"&per_page=10",token)
        run=next((r for r in runs.get("workflow_runs",[]) if r.get("head_sha")==sha and r.get("head_branch")==branch and r.get("event")=="push"),None)
        if not run:return out
        rid=run.get("id")
        if type(rid) is not int or rid<1:raise ValueError("run")
        out["run_url"]="https://github.com/"+repo+"/actions/runs/"+str(rid)
        if run.get("status")!="completed":return {**out,"build_status":"running"}
        if run.get("conclusion")!="success":return {**out,"build_status":"failed"}
        arts=send("GET",root+"/actions/runs/"+str(rid)+"/artifacts?per_page=30",token)
        a=next((x for x in arts.get("artifacts",[]) if x.get("name")=="DNZ-Android-App-test" and x.get("expired") is False and type(x.get("id")) is int and x["id"]>0 and x.get("size_in_bytes",0)>0),None)
        if not a:return {**out,"build_status":"artifact_missing"}
        if send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]!=sha:return {**out,"build_status":"source_changed"}
        return {**out,"build_status":"verified_ci","apk_url":out["run_url"]+"/artifacts/"+str(a["id"]),"artifact_bytes":a["size_in_bytes"]}
    except HTTPError as e:
        if e.code in (401,403,404):return {**out,"build_status":"access_unavailable"}
        raise
