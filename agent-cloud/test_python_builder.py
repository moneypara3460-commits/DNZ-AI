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
