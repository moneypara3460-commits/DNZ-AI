import unittest, os, tempfile
from unittest.mock import patch
from godot_builder import generate,write_project
from github_tool import make_branch,status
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
