"""Scoped GitHub tool. Fixed generated assets only; never overwrite or merge. Trusted build-base carries CI."""
import os,json,re,secrets
from urllib.error import HTTPError
from urllib.request import Request,build_opener,HTTPRedirectHandler
from godot_builder import generate
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):raise ValueError("redirect refused")
def config():
    repo=os.getenv("DNZ_GITHUB_REPO","");token=os.getenv("DNZ_GITHUB_TOKEN","")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+",repo) or not token:raise ValueError("GitHub repository or token not configured")
    return repo,token
def request(method,path,token,body=None):
    url="https://api.github.com"+path
    data=json.dumps(body).encode() if body is not None else None
    req=Request(url,data=data,method=method,headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","Content-Type":"application/json","User-Agent":"DNZAgent"})
    with build_opener(NoRedirect).open(req,timeout=15) as r:return json.loads(r.read(500001))
def status(send=request):
    repo,token=config()
    result=send("GET","/repos/"+repo,token)
    if result.get("full_name","").lower()!=repo.lower():raise ValueError("repository mismatch")
    return {"repository":repo,"default_branch":result["default_branch"],"private":result["private"]}
def make_branch(prompt,send=request):
    repo,token=config()
    meta=status(send)
    if not meta["private"]:raise ValueError("private workspace required")
    default="dnz/build-base"
    base="/repos/"+repo+"/git/"
    head=send("GET",base+"ref/heads/"+default,token)["object"]["sha"]
    if not re.fullmatch(r"[a-f0-9]{40}",head):raise ValueError("invalid head")
    parent_tree=send("GET",base+"commits/"+head,token)["tree"]["sha"]
    name="dnz/generated-"+secrets.token_hex(8)
    folder="dnz-generated/"+name.split("/")[-1]+"/"
    tree=send("POST",base+"trees",token,{"base_tree":parent_tree,"tree":[{"path":folder+p,"mode":"100644","type":"blob","content":v} for p,v in generate(prompt).items()]})["sha"]
    commit=send("POST",base+"commits",token,{"message":"DNZ generated Godot 3D prototype","tree":tree,"parents":[head]})["sha"]
    if not re.fullmatch(r"[a-f0-9]{40}",commit):raise ValueError("invalid commit")
    result=send("POST",base+"refs",token,{"ref":"refs/heads/"+name,"sha":commit})
    if result["object"]["sha"]!=commit or result["ref"]!="refs/heads/"+name:raise ValueError("branch not verified")
    return {"repository":repo,"branch":name,"commit":commit,"path":folder,"url":"https://github.com/"+repo+"/tree/"+name,"merged":False,"runtime_test":"awaiting independent CI verification","build_url":"https://github.com/"+repo+"/actions?query=branch%3A"+name.replace("/","%2F"),"build_status":"requested via branch push; not verified"}

def build_status(branch,send=request):
    """Read only: exact current source commit, known workflow, nonexpired artifact."""
    if not re.fullmatch(r"dnz/generated-[a-f0-9]{16}",branch):raise ValueError("invalid generated branch")
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    root="/repos/"+repo
    sha=send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]
    if not re.fullmatch(r"[a-f0-9]{40}",sha):raise ValueError("invalid head")
    out={"branch":branch,"commit":sha,"build_status":"unverified","apk_url":None}
    try:
        runs=send("GET",root+"/actions/workflows/dnz-godot-android.yml/runs?event=push&head_sha="+sha+"&per_page=10",token)
        run=next((x for x in runs.get("workflow_runs",[]) if x.get("head_sha")==sha and x.get("head_branch")==branch and x.get("event")=="push"),None)
        if run is None:return {**out,"build_status":"not_found"}
        rid=run.get("id")
        if type(rid) is not int or rid<1:raise ValueError("invalid run")
        out.update(run_url="https://github.com/"+repo+"/actions/runs/"+str(rid))
        if run.get("status")!="completed":return {**out,"build_status":"running"}
        if run.get("conclusion")!="success":return {**out,"build_status":"failed","run_id":rid,"conclusion":run.get("conclusion")}
        artifacts=send("GET",root+"/actions/runs/"+str(rid)+"/artifacts?per_page=30",token)
        a=next((x for x in artifacts.get("artifacts",[]) if x.get("name")=="DNZ-Godot-ARM64-test" and x.get("expired") is False and type(x.get("id")) is int and x["id"]>0 and x.get("size_in_bytes",0)>0),None)
        if not a:return {**out,"build_status":"artifact_missing"}
        return {**out,"build_status":"verified_ci","apk_url":out["run_url"]+"/artifacts/"+str(a["id"]),"device_test":"not verified"}
    except HTTPError as e:
        if e.code in (401,403,404):return {**out,"build_status":"actions_read_unavailable"}
        raise

def project_inventory(send=request):
    """Recover project refs from GitHub even when a free worker loses its SQLite disk."""
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    rows=send("GET","/repos/"+repo+"/branches?per_page=100",token)
    if not isinstance(rows,list):raise ValueError("branch list invalid")
    result=[]
    for row in rows:
        name=row.get("name","")
        sha=row.get("commit",{}).get("sha","")
        if re.fullmatch(r"dnz/(?:generated|python|app)-[a-f0-9]{16}",name) and re.fullmatch(r"[a-f0-9]{40}",sha):
            result.append({"branch":name,"commit":sha})
    return {"projects":result[:30],"partial":len(rows)>=100 or len(result)>30,"storage":"GitHub branch refs; not chat history"}
