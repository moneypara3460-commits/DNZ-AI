import unittest,os,hashlib,base64
from unittest.mock import patch
from urllib.error import HTTPError
from godot_builder import generate
from repair import known_repair,repair_branch,RULES

class RepairTests(unittest.TestCase):
    def test_known_faults_and_unknown_refusal(self):
        original=generate("uzay zor")
        for rule,(name,old,new) in RULES.items():
            broken={**original,name:original[name].replace(new,old,1)}
            self.assertEqual(known_repair(broken),(rule,original))
        self.assertIsNone(known_repair(original))
        self.assertIsNone(known_repair({**original,"main.gd":"arbitrary"}))
        self.assertIsNone(known_repair({**original,"extra":"file"}))
    def test_scope_success_no_write(self):
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            def send(m,p,t,b=None):
                self.assertEqual(m,"GET")
                return {"full_name":"test/game","private":True,"default_branch":"main"}
            def inspect(b,s):return {"commit":"a"*40,"build_status":"verified_ci"}
            self.assertEqual(repair_branch("dnz/generated-0123456789abcdef",send,inspect)["repair_status"],"no_change")
            with self.assertRaises(ValueError):repair_branch("main",send,inspect)
    def test_failed_run_creates_only_new_candidate(self):
        branch="dnz/generated-0123456789abcdef"; sha="a"*40
        folder="dnz-generated/generated-0123456789abcdef"
        files=generate("uzay zor");files["main.gd"]=files["main.gd"].replace("extends Node3D","extnds Node3D",1)
        blobs={};listing=[];calls=[]
        for n,v in files.items():
            raw=v.encode();h=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
            blobs[h]={"encoding":"base64","content":base64.b64encode(raw).decode()}
            listing.append({"name":n,"path":folder+"/"+n,"type":"file","size":len(raw),"sha":h})
        def send(m,p,t,b=None):
            calls.append((m,p,b))
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if "/runs/10/jobs" in p:return {"jobs":[{"head_sha":sha,"conclusion":"failure","steps":[{"name":"Import and run real engine test","conclusion":"failure"}]}]}
            if "/contents/" in p:return listing
            if "/blobs/" in p:return blobs[p.split("/")[-1]]
            if p.endswith("/ref/heads/"+branch):return {"object":{"sha":sha}}
            if p.endswith("/ref/heads/dnz/build-base"):return {"object":{"sha":"b"*40}}
            if "/ref/heads/dnz/generated-" in p:raise HTTPError(p,404,"missing",None,None)
            if "/git/commits/" in p:return {"tree":{"sha":"c"*40}}
            if p.endswith("/git/trees"):return {"sha":"d"*40}
            if p.endswith("/git/commits"):return {"sha":"e"*40}
            if p.endswith("/git/refs"):return {"ref":b["ref"],"object":{"sha":"e"*40}}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            out=repair_branch(branch,send,lambda b,s:{"commit":sha,"build_status":"failed","conclusion":"failure","run_id":10})
        self.assertEqual(out["repair_status"],"candidate_created")
        self.assertEqual(out["build_status"],"pending_ci")
        self.assertNotEqual(out["candidate_branch"],branch)
        self.assertTrue(all(m in ("GET","POST") for m,p,b in calls))
        newfiles=next(b["tree"] for m,p,b in calls if p.endswith("/git/trees"))
        self.assertEqual({x["path"].split("/")[-1]:x["content"] for x in newfiles},generate("uzay zor"))
        self.assertTrue(all(x["path"].startswith("dnz-generated/") for x in newfiles))

    def test_verify_repair_exact_candidate(self):
        from repair import verify_repair
        branch="dnz/generated-0123456789abcdef";sha="a"*40;candidate="b"*40
        name="dnz/generated-"+hashlib.sha256(("dnz-repair-v1:"+sha).encode()).hexdigest()[:16]
        original=generate("uzay zor")
        broken={**original,"main.gd":original["main.gd"].replace("extends Node3D","extnds Node3D",1)}
        blobs={};lists={}
        for ref,files in ((branch,broken),(name,original)):
            folder="dnz-generated/"+ref.split("/")[-1]
            lists[folder]=[]
            for n,v in files.items():
                raw=v.encode();h=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
                blobs[h]={"encoding":"base64","content":base64.b64encode(raw).decode()}
                lists[folder].append({"name":n,"path":folder+"/"+n,"type":"file","size":len(raw),"sha":h})
        def send(m,p,t,b=None):
            self.assertEqual(m,"GET")
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if p.endswith("/ref/heads/"+branch):return {"object":{"sha":sha}}
            if p.endswith("/ref/heads/"+name):return {"object":{"sha":candidate}}
            if "/contents/" in p:return lists[p.split("/contents/")[1].split("?")[0]]
            if "/blobs/" in p:return blobs[p.split("/")[-1]]
            if p.endswith("/commits/"+candidate):return {"message":"DNZ REPAIR extends_typo for "+sha}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            ok=verify_repair(branch,send,lambda b,s:{"commit":candidate,"build_status":"verified_ci","apk_url":"https://github.com/test/game/actions/runs/1/artifacts/2"})
            self.assertEqual(ok["repair_status"],"verified_ci")
            self.assertEqual(ok["device_test"],"not verified")
            stale=verify_repair(branch,send,lambda b,s:{"commit":"c"*40,"build_status":"verified_ci"})
            self.assertEqual(stale["repair_status"],"source_changed")
            running=verify_repair(branch,send,lambda b,s:{"commit":candidate,"build_status":"running"})
            self.assertEqual(running["repair_status"],"running")
