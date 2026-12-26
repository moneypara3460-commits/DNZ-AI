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
if __name__=="__main__":unittest.main()
