import unittest,os,json
from unittest.mock import patch
import worker
from github_tool import project_inventory
from browser_reader import compare_documents
class JarvisTests(unittest.TestCase):
    def test_inventory_read_only(self):
        def send(m,p,t,b=None):
            self.assertEqual(m,"GET")
            if p.endswith("/repos/test/game"):return {"full_name":"test/game","private":True,"default_branch":"main"}
            return [{"name":"main","commit":{"sha":"a"*40}},{"name":"dnz/generated-0123456789abcdef","commit":{"sha":"b"*40}}]
        with patch.dict(os.environ,{"DNZ_GITHUB_REPO":"test/game","DNZ_GITHUB_TOKEN":"fake"}):
            self.assertEqual(len(project_inventory(send)["projects"]),1)
    def test_models_fixed_destinations(self):
        for provider,model in (("google","gemini-test"),("nvidia","nvidia/test"),("openrouter","test/model:free")):
            with patch.dict(os.environ,{"DNZ_MODEL_PROVIDER":provider,"DNZ_MODEL_API_KEY":"fake","DNZ_MODEL_NAME":model}):
                with patch.object(worker,"network",return_value={"choices":[{"message":{"content":"test"}}]}) as n:
                    self.assertEqual(worker.model_answer("hello","draft"),"test")
                    self.assertEqual(n.call_args.args[0],worker.MODEL_ENDPOINTS[provider])
                    self.assertEqual(json.loads(n.call_args.args[1])["max_tokens"],2048)
        with patch.dict(os.environ,{"DNZ_MODEL_PROVIDER":"openrouter","DNZ_MODEL_API_KEY":"fake","DNZ_MODEL_NAME":"paid/model"}):
            with self.assertRaises(ValueError):worker.model_config()
    def test_documents(self):
        urls="https://docs.python.org/3/library/json.html | https://docs.python.org/3/library/re.html"
        s=compare_documents(urls,lambda u:"<p>Some documentation about programming and JSON and regular expressions.</p>")
        self.assertIn("json.html",s);self.assertIn("re.html",s)
        with self.assertRaises(ValueError):compare_documents("https://localhost/x | "+urls)
