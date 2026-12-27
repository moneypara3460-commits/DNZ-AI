"""Bounded, one-shot repair of known generated Godot source faults.
Never executes repository content or model instructions, changes workflows, or overwrites a ref.
"""
import base64, hashlib, re
from github_tool import config,status,request,build_status
from godot_builder import generate

NAMES={"project.godot","main.tscn","main.gd","README.md"}
BRANCH=r"dnz/generated-[a-f0-9]{16}"
SHA=r"[a-f0-9]{40}"
RULES={
    "extends_typo":("main.gd","extnds Node3D\n","extends Node3D\n"),
    "scene_path_typo":("project.godot",'run/main_scene="res://main.tscnn"','run/main_scene="res://main.tscn"'),
    "script_path_typo":("main.tscn",'path="res://main.gdd"','path="res://main.gd"'),
}
def known_repair(files):
    if set(files)!=NAMES:return None
    # Whitelist exact generator variants after exactly one known mutation.
    for rule,(name,old,new) in RULES.items():
        if files[name].count(old)!=1:continue
        candidate={**files,name:files[name].replace(old,new,1)}
        for theme in ("uzay","korku","neon"):
            for difficulty in ("","kolay","zor"):
                if candidate==generate(theme+" "+difficulty):
                    return rule,candidate
    return None

def read_files(root,folder,sha,token,send):
    if not re.fullmatch(SHA,sha):raise ValueError("invalid commit")
    listing=send("GET",root+"/contents/"+folder+"?ref="+sha,token)
    if not isinstance(listing,list) or len(listing)!=4 or {x.get("name") for x in listing}!=NAMES:raise ValueError("unexpected project files")
    files={}
    for item in listing:
        n=item["name"]
        if item.get("type")!="file" or item.get("path")!=folder+"/"+n or not 0<item.get("size",0)<64000 or not re.fullmatch(SHA,item.get("sha","")):raise ValueError("invalid file")
        blob=send("GET",root+"/git/blobs/"+item["sha"],token)
        if blob.get("encoding")!="base64":raise ValueError("invalid encoding")
        raw=base64.b64decode("".join(blob["content"].split()),validate=True)
        if len(raw)!=item["size"] or hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()!=item["sha"]:raise ValueError("blob mismatch")
        files[n]=raw.decode("utf-8")
    return files

def repair_branch(branch,send=request,inspect=build_status):
    if not re.fullmatch(BRANCH,branch):raise ValueError("invalid branch")
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    root="/repos/"+repo
    b=inspect(branch,send)
    out={"source_branch":branch,"source_commit":b["commit"],"repair_status":"no_change","reason":b["build_status"],"run_url":b.get("run_url")}
    if b["build_status"]!="failed" or b.get("conclusion")!="failure":return out
    rid=b.get("run_id")
    if type(rid) is not int or rid<=0:raise ValueError("invalid run")
    jobs=send("GET",root+"/actions/runs/"+str(rid)+"/jobs?per_page=30",token)
    failed=[s.get("name") for j in jobs.get("jobs",[]) if j.get("head_sha")==b["commit"] and j.get("conclusion")=="failure" for s in j.get("steps",[]) if s.get("conclusion")=="failure"]
    out["failed_steps"]=failed
    if "Import and run real engine test" not in failed:return {**out,"reason":"unsupported_failed_stage"}
    folder="dnz-generated/"+branch.split("/")[-1]
    try:files=read_files(root,folder,b["commit"],token,send)
    except ValueError:return {**out,"reason":"unsupported_source"}
    patch=known_repair(files)
    if not patch:return {**out,"reason":"unknown_source_fault"}
    rule,fixed=patch
    # Source may have moved during inspection; refuse rather than repair stale head.
    if send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]!=b["commit"]:return {**out,"reason":"source_changed"}
    # Stable candidate name for this exact broken commit prevents repeated spending.
    name="dnz/generated-"+hashlib.sha256(("dnz-repair-v1:"+b["commit"]).encode()).hexdigest()[:16]
    from urllib.error import HTTPError
    try:
        existing=send("GET",root+"/git/ref/heads/"+name,token)
        return {**out,"repair_status":"candidate_exists","candidate_branch":name,"reason":"no_overwrite"}
    except HTTPError as e:
        if e.code!=404:raise
    head=send("GET",root+"/git/ref/heads/dnz/build-base",token)["object"]["sha"]
    if not re.fullmatch(SHA,head):raise ValueError("invalid base")
    tree=send("GET",root+"/git/commits/"+head,token)["tree"]["sha"]
    if not re.fullmatch(SHA,tree):raise ValueError("invalid base tree")
    path="dnz-generated/"+name.split("/")[-1]+"/"
    newtree=send("POST",root+"/git/trees",token,{"base_tree":tree,"tree":[{"path":path+n,"mode":"100644","type":"blob","content":v} for n,v in fixed.items()]})["sha"]
    if not re.fullmatch(SHA,newtree):raise ValueError("invalid tree")
    commit=send("POST",root+"/git/commits",token,{"message":"DNZ REPAIR "+rule+" for "+b["commit"],"tree":newtree,"parents":[head]})["sha"]
    if not re.fullmatch(SHA,commit):raise ValueError("invalid candidate commit")
    result=send("POST",root+"/git/refs",token,{"ref":"refs/heads/"+name,"sha":commit})
    if result.get("ref")!="refs/heads/"+name or result.get("object",{}).get("sha")!=commit:raise ValueError("candidate not verified")
    return {**out,"repair_status":"candidate_created","reason":rule,"candidate_branch":name,"candidate_commit":commit,"build_status":"pending_ci","source_preserved":True,"url":"https://github.com/"+repo+"/tree/"+name}

def verify_repair(branch,send=request,inspect=build_status):
    """Read-only recovery of the candidate for the exact original source revision."""
    from urllib.error import HTTPError
    if not re.fullmatch(BRANCH,branch):raise ValueError("invalid branch")
    repo,token=config()
    if not status(send)["private"]:raise ValueError("private workspace required")
    root="/repos/"+repo
    sha=send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]
    if not re.fullmatch(SHA,sha):raise ValueError("invalid source commit")
    name="dnz/generated-"+hashlib.sha256(("dnz-repair-v1:"+sha).encode()).hexdigest()[:16]
    out={"source_branch":branch,"source_commit":sha,"candidate_branch":name,"repair_status":"unverified"}
    try:
        candidate=send("GET",root+"/git/ref/heads/"+name,token)["object"]["sha"]
        if not re.fullmatch(SHA,candidate):raise ValueError("invalid candidate commit")
        source=read_files(root,"dnz-generated/"+branch.split("/")[-1],sha,token,send)
        patch=known_repair(source)
        if not patch:return {**out,"repair_status":"unknown_source_fault"}
        rule,fixed=patch
        meta=send("GET",root+"/git/commits/"+candidate,token)
        if meta.get("message")!="DNZ REPAIR "+rule+" for "+sha:return {**out,"repair_status":"candidate_mismatch"}
        actual=read_files(root,"dnz-generated/"+name.split("/")[-1],candidate,token,send)
        if actual!=fixed:return {**out,"repair_status":"candidate_mismatch"}
        result=inspect(name,send)
        if result.get("commit")!=candidate or send("GET",root+"/git/ref/heads/"+branch,token)["object"]["sha"]!=sha:
            return {**out,"repair_status":"source_changed"}
        return {**out,"candidate_commit":candidate,"repair_status":"verified_ci" if result["build_status"]=="verified_ci" else result["build_status"],"apk_url":result.get("apk_url"),"run_url":result.get("run_url"),"device_test":"not verified"}
    except HTTPError as e:
        if e.code==404:return {**out,"repair_status":"candidate_missing_or_unavailable"}
        if e.code in (401,403):return {**out,"repair_status":"access_unavailable"}
        raise
    except ValueError:return {**out,"repair_status":"candidate_mismatch"}
