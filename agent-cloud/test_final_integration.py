import os,unittest,json,hashlib
from unittest.mock import patch
from app_builder import make_app,validate
from browser_reader import web_search
import worker
class IntegrationTests(unittest.TestCase):
    def test_real_model_spec_runtime_and_fallback(self):
        spec={"title":"İşçilik Hesabı","labels":["Saat","Ücret"],"operation":"product","unit":"₺"}
        result=make_app("işçilik",lambda p:json.dumps(spec))
        self.assertEqual(result["design_source"],"validated_model_design")
        self.assertEqual(result["sha256"],hashlib.sha256(result["content"].encode()).hexdigest())
        self.assertIn("runtime_test",result["stages"])
        self.assertFalse(result["published"])
        fallback=make_app("bütçe",lambda p:'{"code":"evil()"}')
        self.assertEqual(fallback["design_source"],"fixed_fallback")
        self.assertNotIn("evil()",fallback["content"])
        with self.assertRaises(ValueError):validate({**spec,"title":"<script>"})
    def test_web_search_opt_in(self):
        calls=[]
        def fetch(url,headers=None):
            calls.append((url,headers))
            return {"web":{"results":[{"url":"https://example.org/doc","title":"<b>Title</b>","description":"desc"},{"url":"http://localhost","title":"bad"}]}}
        with patch.dict(os.environ,{"DNZ_SEARCH_ENABLED":"0","DNZ_SEARCH_API_KEY":"fake"}):
            self.assertIn("etkinleştirilmemiş",web_search("Godot",fetch))
            self.assertEqual(calls,[])
        with patch.dict(os.environ,{"DNZ_SEARCH_ENABLED":"1","DNZ_SEARCH_API_KEY":"fake"}):
            out=web_search("Godot",fetch)
            self.assertIn("https://example.org/doc",out)
            self.assertNotIn("localhost",out)
            self.assertNotIn("<b>",out)
        self.assertTrue(calls[0][0].startswith("https://api.search.brave.com/res/v1/web/search?"))
    def test_inspection_already_passed_is_readonly(self):
        with patch.object(worker,"build_status",return_value={"build_status":"verified_ci"}),patch.object(worker,"repair_branch") as repair:
            self.assertIsNone(json.loads(worker.execute("github_inspect","dnz/generated-0123456789abcdef"))["repair"])
            repair.assert_not_called()
