import unittest, json, hashlib
from browser_reader import allowed_url,read_public_page
from project_builder import build,design,spec
class V3Tests(unittest.TestCase):
    def test_public_browser_scope(self):
        url="https://docs.python.org/3/library/json.html"
        self.assertTrue(allowed_url(url))
        for bad in ["http://docs.python.org/3/a","https://docs.python.org@evil.com/3/a","https://docs.python.org/3/../secret","https://docs.python.org/3/%2e%2e/x","https://docs.python.org/3/a?token=x","https://127.0.0.1/3/a","https://docs.python.org:443/3/a","https://developer.android.com/account"]:
            self.assertFalse(allowed_url(bad),bad)
        out=read_public_page(url,lambda _: "<html><script>SECRET</script><p>JSON is a lightweight data interchange format with standard library support.</p><a href='/3/library/os.html'>OS</a><a href='https://evil.com/'>bad</a></html>")
        self.assertIn("https://docs.python.org/3/library/os.html",out);self.assertNotIn("SECRET",out);self.assertNotIn("evil.com",out)
    def test_design_retry_and_artifact(self):
        calls=[]
        def model(prompt,error):
            calls.append(error)
            return '{"theme":"evil"}' if len(calls)==1 else '{"title":"Uzay Oyunu","theme":"space","speed":3,"spawn":30}'
        result=build("uzay oyunu",model)
        self.assertEqual(result["design_source"],"model_verified");self.assertEqual(len(calls),2)
        self.assertEqual(result["sha256"],hashlib.sha256(result["content"].encode()).hexdigest())
        self.assertIn("Uzay Oyunu",result["content"]);self.assertNotIn("https://",result["content"])
        self.assertEqual(build("korku",lambda p,e:"invalid")["design_source"],"template_fallback")
        with self.assertRaises(ValueError):spec({"title":"<script>","theme":"neon","speed":3,"spawn":30})
    def test_bad_types(self):
        for speed in (True,1,99,"3"):
            with self.assertRaises(ValueError):spec({"title":"Test","theme":"neon","speed":speed,"spawn":30})
