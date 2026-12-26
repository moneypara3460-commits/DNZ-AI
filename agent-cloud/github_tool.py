"""Scoped GitHub tool. Fixed generated assets only; never overwrite or merge. Trusted build-base carries CI."""
import os,json,re,secrets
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
