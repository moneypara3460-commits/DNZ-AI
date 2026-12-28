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
        for provider,model in (("google","gemini-test"),("nvidia","nvidia/test"),("openrouter","test/model:free"),("openrouter","openrouter/free")):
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

    def test_model_probe_nonce_and_budget(self):
        with patch.dict(os.environ,{"DNZ_MODEL_PROVIDER":"openai","DNZ_MODEL_API_KEY":"private","DNZ_MODEL_NAME":"test-model"}):
            def send(url,data,headers):
                body=json.loads(data)
                self.assertEqual(body["max_tokens"],64)
                challenge=body["messages"][1]["content"].split()[-1]
                return {"choices":[{"message":{"content":challenge}}]}
            with patch.object(worker,"network",side_effect=send) as n:
                result=json.loads(worker.execute("model_probe","test"))
                self.assertTrue(result["live_test"])
                self.assertEqual(result["status"],"verified")
                self.assertGreaterEqual(result["elapsed_ms"],0)
                self.assertEqual(n.call_count,1)
                self.assertNotIn("private",json.dumps(result))
    def test_model_probe_failures(self):
        from urllib.error import HTTPError
        with patch.dict(os.environ,{"DNZ_MODEL_PROVIDER":"openai","DNZ_MODEL_API_KEY":"private","DNZ_MODEL_NAME":"test-model"}):
            for code,status in [(401,"authentication"),(429,"rate_or_quota_limit"),(402,"payment_required"),(503,"provider_error")]:
                with patch.object(worker,"network",side_effect=HTTPError("https://example.com",code,"private",{},None)) as n:
                    result=worker.model_probe()
                    self.assertFalse(result["live_test"])
                    self.assertEqual(result["status"],status)
                    self.assertNotIn("private",json.dumps(result))
                    self.assertEqual(n.call_count,1)
            with patch.object(worker,"network",return_value={"choices":[{"message":{"content":"DNZ_OK"}}]}):
                self.assertEqual(worker.model_probe()["status"],"unexpected_reply")
        with patch.dict(os.environ,{"DNZ_MODEL_API_KEY":""}):
            with patch.object(worker,"network") as n:
                self.assertEqual(worker.model_probe()["status"],"not_configured")
                n.assert_not_called()

    def test_free_router_probe_budget(self):
        with patch.dict(os.environ,{"DNZ_MODEL_PROVIDER":"openrouter","DNZ_MODEL_API_KEY":"private","DNZ_MODEL_NAME":"openrouter/free"}):
            def send(url,data,headers):
                body=json.loads(data)
                self.assertEqual(body["max_tokens"],1024)
                self.assertEqual(body["reasoning"],{"exclude":True})
                self.assertEqual(body["model"],"openrouter/free")
                challenge=body["messages"][1]["content"].split()[-1]
                return {"choices":[{"message":{"content":challenge},"finish_reason":"stop"}]}
            with patch.object(worker,"network",side_effect=send) as n:
                self.assertTrue(worker.model_probe()["live_test"])
                self.assertEqual(n.call_count,1)
            with patch.object(worker,"network",return_value={"choices":[{"message":{"content":None},"finish_reason":"length"}]}):
                self.assertFalse(worker.model_probe()["live_test"])
