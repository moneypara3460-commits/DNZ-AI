import unittest,json,os
from unittest.mock import patch
from python_builder import validate,make_python,python_status
FILES={"main.py":"def total(values):\n    return sum(values)\n","test_main.py":"import unittest\nfrom main import total\nclass TestTotal(unittest.TestCase):\n    def test_total(self):\n        self.assertEqual(total([1,2]),3)\n","README.md":"# Example"}
class PythonBuilderTests(unittest.TestCase):
    def test_ast_refuses_out_of_scope(self):
        self.assertEqual(validate(json.dumps(FILES)),FILES)
        for main in ("import os","import socket","open('/tmp/test')","getattr(1,'__class__')","(1).__class__","import subprocess"):
            with self.assertRaises(ValueError):validate(json.dumps({**FILES,"main.py":main}))
        with self.assertRaises(ValueError):validate(json.dumps({**FILES,".github/workflows/x.yml":"x"}))
    def test_creates_new_branch_only(self):
        calls=[]
        def send(m,p,t,b=None):
            calls.append((m,p,b))
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if p.endswith("/ref/heads/dnz/python-build-base"):return {"object":{"sha":"a"*40}}
            if "/git/commits/" in p:return {"tree":{"sha":"b"*40}}
            if p.endswith("/trees"):return {"sha":"c"*40}
            if p.endswith("/commits"):return {"sha":"d"*40}
            if p.endswith("/refs"):return {"ref":b["ref"],"object":{"sha":"d"*40}}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            r=make_python("sum",lambda p:json.dumps(FILES),send)
        self.assertEqual(r["status"],"pending_ci")
        self.assertTrue(r["branch"].startswith("dnz/python-"))
        self.assertTrue(all(m in ("GET","POST") for m,p,b in calls))
        self.assertEqual(len(next(b["tree"] for m,p,b in calls if p.endswith("/trees"))),3)
    def test_verifies_exact_ci_commit(self):
        branch="dnz/python-0123456789abcdef";sha="a"*40
        def send(m,p,t,b=None):
            self.assertEqual(m,"GET")
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if "/ref/heads/" in p:return {"object":{"sha":sha}}
            if "/workflows/" in p:return {"workflow_runs":[{"id":1,"head_sha":"b"*40,"head_branch":branch,"event":"push","status":"completed","conclusion":"success"},{"id":2,"head_sha":sha,"head_branch":branch,"event":"push","status":"completed","conclusion":"success"}]}
            if "/runs/2/artifacts" in p:return {"artifacts":[{"name":"DNZ-Python-test-evidence","id":99,"size_in_bytes":10,"expired":False}]}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            r=python_status(branch,send)
        self.assertEqual(r["status"],"generated_tests_passed")
        self.assertFalse(r["independent_correctness"])
        self.assertTrue(r["evidence_url"].endswith("/runs/2/artifacts/99"))

    def test_model_repair_keeps_original_tests_and_ref(self):
        import hashlib,base64
        from urllib.error import HTTPError
        from python_builder import repair_python,repair_name
        branch="dnz/python-0123456789abcdef";sha="a"*40;name=repair_name(sha)
        bad={**FILES,"main.py":"def total(values):\n    return 0\n"}
        folder="dnz-python/"+branch.split("/")[-1];entries=[];blobs={};writes=[]
        for k,v in bad.items():
            raw=v.encode();h=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
            blobs[h]={"encoding":"base64","content":base64.b64encode(raw).decode()}
            entries.append({"name":k,"path":folder+"/"+k,"type":"file","size":len(raw),"sha":h})
        def send(m,p,t,b=None):
            if m!="GET":writes.append((m,p,b))
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if "/runs/1/jobs" in p:return {"jobs":[{"head_sha":sha,"conclusion":"failure","steps":[{"name":"Execute generated unit tests without network or credentials","conclusion":"failure"}]}]}
            if p.endswith("/commits/"+sha):return {"message":"DNZ model-generated Python project (tests pending)"}
            if p.endswith("/ref/heads/"+name):raise HTTPError(p,404,"missing",None,None)
            if p.endswith("/ref/heads/"+branch):return {"object":{"sha":sha}}
            if "/contents/" in p:return entries
            if "/blobs/" in p:return blobs[p.split("/")[-1]]
            if p.endswith("/ref/heads/dnz/python-build-base"):return {"object":{"sha":"b"*40}}
            if p.endswith("/commits/"+"b"*40):return {"tree":{"sha":"c"*40}}
            if p.endswith("/trees"):return {"sha":"d"*40}
            if p.endswith("/commits"):return {"sha":"e"*40}
            if p.endswith("/refs"):return {"ref":b["ref"],"object":{"sha":"e"*40}}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            r=repair_python(branch,lambda p:json.dumps({"main.py":FILES["main.py"]}),send,lambda b,s:{"commit":sha,"status":"failed","conclusion":"failure","run_id":1})
        self.assertEqual(r["status"],"candidate_created")
        self.assertTrue(r["tests_preserved"])
        self.assertEqual(r["candidate_branch"],name)
        changed=next(b["tree"] for m,p,b in writes if p.endswith("/trees"))
        self.assertEqual({x["path"].split("/")[-1]:x["content"] for x in changed},FILES)
        self.assertEqual([m for m,p,b in writes],["POST","POST","POST"])
