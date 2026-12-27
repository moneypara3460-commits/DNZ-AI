import tempfile, unittest, pathlib, zipfile, hashlib
from publisher import draft
class PublisherTests(unittest.TestCase):
    def test_dry_and_mock_draft(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/"test.aab"
            with zipfile.ZipFile(p,"w") as z:
                z.writestr("base/manifest/AndroidManifest.xml","test")
                z.writestr("META-INF/TEST.RSA","mock")
            digest=hashlib.sha256(p.read_bytes()).hexdigest()
            self.assertFalse(draft(p,"com.dnz.example",digest)["published"])
            calls=[]
            def send(method,url,token,body=None,ctype="application/json"):
                calls.append((method,url))
                if url.endswith("/edits"):return {"id":"edit1"}
                if "/bundles?" in url:return {"versionCode":123}
                if method=="GET":return {"releases":[]}
                return {}
            result=draft(p,"com.dnz.example",digest,"mock",True,send)
            self.assertEqual(result["status"],"uncommitted_validated_edit")
            self.assertTrue(all(":commit" not in u and "production" not in u for _,u in calls))
            with self.assertRaises(ValueError):draft(p,"com.dnz.example","bad")
    def test_version_status_is_readonly(self):
        import os
        from unittest.mock import patch
        from publisher import version_status
        calls=[]
        def send(m,u,t,body=None,ctype="application/json"):
            calls.append((m,u))
            return {"generatedApks":[{}]}
        with patch.dict(os.environ,{"DNZ_PLAY_PACKAGE":"com.dnz.example","DNZ_PLAY_VERSION_CODE":"123","DNZ_PLAY_ACCESS_TOKEN":"fake"}):
            result=version_status(send)
            self.assertEqual(result["status"],"metadata_verified")
            self.assertFalse(result["publication_verified"])
        self.assertEqual(calls,[("GET","https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.dnz.example/generatedApks/123")])
if __name__=="__main__":unittest.main()
