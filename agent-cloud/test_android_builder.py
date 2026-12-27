import unittest,json,os
from unittest.mock import patch
from android_builder import BASE,save_android_app,android_status
from android_app_schema import validate,render
SPEC={"title":"Bütçe","subtitle":"Kalan tutar","theme":"ocean","fields":[{"id":"income","label":"Gelir"},{"id":"expense","label":"Gider"}],"results":[{"label":"Bakiye","unit":"₺","expr":{"op":"sub","left":{"field":"income"},"right":{"field":"expense"}}}]}
class BuilderTests(unittest.TestCase):
    def test_validates_bounded_form(self):
        self.assertEqual(validate(SPEC),SPEC)
        self.assertIn("connect-src 'none'",render(SPEC))
        for bad in ({**SPEC,"title":"<script>"},{**SPEC,"fields":[{"id":"go","label":"Bad"}]},{**SPEC,"results":[{"label":"x","unit":"","expr":{"code":"evil()"}}]}):
            with self.assertRaises(ValueError):validate(bad)
    def test_new_branch_only_and_pinned_base(self):
        writes=[]
        def send(m,p,t,b=None):
            if m=="POST":writes.append((p,b))
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if p.endswith("/commits/"+BASE):return {"sha":BASE,"tree":{"sha":"b"*40}}
            if p.endswith("/trees"):return {"sha":"c"*40}
            if p.endswith("/commits"):return {"sha":"d"*40}
            if p.endswith("/refs"):return {"ref":b["ref"],"object":{"sha":"d"*40}}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):r=save_android_app(json.dumps(SPEC),send)
        self.assertEqual(r["build_status"],"pending_ci")
        self.assertEqual(len(writes),3)
        self.assertEqual(writes[1][1]["parents"],[BASE])
        self.assertEqual(len(writes[0][1]["tree"]),1)
        self.assertTrue(writes[0][1]["tree"][0]["path"].endswith("/spec.json"))
    def test_verified_exact_ci_and_artifact(self):
        branch="dnz/app-0123456789abcdef";sha="a"*40
        def send(m,p,t,b=None):
            self.assertEqual(m,"GET")
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            if "/ref/heads/" in p:return {"object":{"sha":sha}}
            if p.endswith("/commits/"+sha):return {"message":"DNZ model-designed offline Android application","parents":[{"sha":BASE}]}
            if "/workflows/" in p:return {"workflow_runs":[{"id":1,"head_sha":sha,"head_branch":branch,"event":"push","status":"completed","conclusion":"success"}]}
            if "/runs/1/artifacts" in p:return {"artifacts":[{"name":"DNZ-Android-App-test","id":2,"size_in_bytes":100,"expired":False}]}
            raise AssertionError(p)
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):r=android_status(branch,send)
        self.assertEqual(r["build_status"],"verified_ci")
        self.assertTrue(r["apk_url"].endswith("/runs/1/artifacts/2"))
        self.assertEqual(r["device_test"],"not verified")
