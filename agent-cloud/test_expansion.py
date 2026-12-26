import unittest, os, tempfile
from unittest.mock import patch
from godot_builder import generate,write_project
from github_tool import make_branch,status,build_status
class ExpansionTests(unittest.TestCase):
    def test_godot_project(self):
        files=generate("uzay oyunu")
        self.assertEqual(set(files),{"project.godot","main.tscn","main.gd","README.md"})
        self.assertIn("Galaksi",files["project.godot"])
        self.assertIn("MeshInstance3D",files["main.gd"])
        with tempfile.TemporaryDirectory() as d:self.assertEqual(len(write_project("korku",d)),4)
    def test_scoped_git_branch(self):
        calls=[]
        def send(method,path,token,body=None):
            calls.append((method,path,body))
            if path.endswith("/repos/test/game"):return {"full_name":"test/game","default_branch":"main","private":True}
            if "/ref/heads/" in path:return {"object":{"sha":"a"*40}}
            if "/commits/" in path:return {"tree":{"sha":"b"*40}}
            if path.endswith("/trees"):return {"sha":"c"*40}
            if path.endswith("/commits"):return {"sha":"d"*40}
            if path.endswith("/refs"):return {"ref":body["ref"],"object":{"sha":"d"*40}}
            raise AssertionError(path)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            r=make_branch("uzay",send)
        self.assertFalse(r["merged"])
        self.assertIn("/git/ref/heads/dnz/build-base",calls[1][1])
        self.assertIn("/actions?query=branch",r["build_url"])
        self.assertEqual(r["build_status"],"requested via branch push; not verified")
        self.assertTrue(r["branch"].startswith("dnz/generated-"))
        self.assertFalse(any(m in ("DELETE","PATCH","PUT") for m,_,_ in calls))
        self.assertTrue(all(p.startswith("/repos/test/game") for _,p,_ in calls))
        self.assertTrue(all(x["path"].startswith("dnz-generated/") for _,p,b in calls if p.endswith("/trees") for x in b["tree"]))

    def test_build_status_exact_commit_and_artifact(self):
        branch="dnz/generated-0123456789abcdef"
        sha="a"*40
        def send(method,path,token,body=None):
            self.assertEqual(method,"GET")
            if path.endswith("/repos/test/game"):return {"full_name":"test/game","default_branch":"main","private":True}
            if "/ref/heads/" in path:return {"object":{"sha":sha}}
            if "/workflows/" in path:return {"workflow_runs":[{"id":1,"head_sha":"b"*40,"head_branch":branch,"event":"push","status":"completed","conclusion":"success"},{"id":2,"head_sha":sha,"head_branch":branch,"event":"push","status":"completed","conclusion":"success"}]}
            if "/runs/2/artifacts" in path:return {"artifacts":[{"name":"DNZ-Godot-ARM64-test","id":99,"expired":False,"size_in_bytes":500}]}
            raise AssertionError(path)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            result=build_status(branch,send)
            self.assertEqual(result["build_status"],"verified_ci")
            self.assertTrue(result["apk_url"].endswith("/runs/2/artifacts/99"))
            with self.assertRaises(ValueError):build_status("../main",send)
    def test_design_variants(self):
        easy=generate("kolay uzay oyunu")["main.gd"]
        hard=generate("zor korku oyunu")["main.gd"]
        self.assertIn("const SPEED: float = 3.0",easy)
        self.assertIn("const SPEED: float = 7.0",hard)
        self.assertNotEqual(easy,hard)
