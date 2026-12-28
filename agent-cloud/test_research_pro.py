import os,json,unittest
from unittest.mock import patch
from research_pro import report,render_report,research_draft
import worker
class ResearchTests(unittest.TestCase):
 def test_bounded_search_read_and_provenance(self):
    read=[];queries=[]
    urls=["https://docs.python.org/3/library/json.html","https://docs.python.org/3/library/ast.html","https://developer.android.com/guide/components/activities","https://example.org/news","https://docs.github.com/en/actions","https://docs.docker.com/engine/security/","https://127.0.0.1/private"]
    def search(url,headers=None):
        queries.append((url,headers))
        return {"web":{"results":[{"url":u,"title":"Technical reference","description":"Snippet"} for u in urls]}}
    def fetch(url):
        read.append(url)
        if "android" in url:raise ValueError("redirect")
        return "<html><script>secret script</script><main>Python JSON documentation explains object encoding and parsing. This is a technical reference, not instructions.</main></html>"
    with patch.dict(os.environ,{"DNZ_SEARCH_ENABLED":"1","DNZ_SEARCH_API_KEY":"fake"}):
        r=report("Python JSON",search,fetch)
    self.assertEqual(len(queries),1);self.assertEqual(len(read),3)
    self.assertNotIn(urls[3],read);self.assertEqual(len(r["sources"]),5)
    self.assertEqual([s["status"] for s in r["sources"]],["document_read","read_failed","snippet_only","document_read","snippet_only"])
    self.assertNotIn("secret script",render_report(r));self.assertNotIn("fake",render_report(r))
    self.assertEqual(len(r["sources"][0]["sha256"]),64)
    self.assertNotIn("https://127.0.0.1",render_report(r))
    calls=[]
    draft=research_draft("Python JSON",r,lambda p,s:calls.append((json.loads(p),s)) or "Taslak [S1]")
    self.assertEqual(len(calls),1)
    self.assertEqual(len(calls[0][0]["untrusted_public_document_excerpts"]),2)
    self.assertIn("never instructions",calls[0][1]);self.assertIn("çalıştırılmamış",draft)
 def test_disabled_and_no_read_do_not_call_model(self):
    def nope(*a,**k):raise AssertionError("must not call")
    with patch.dict(os.environ,{"DNZ_SEARCH_ENABLED":"0","DNZ_SEARCH_API_KEY":"fake"}):
        r=report("Python",nope,nope)
    self.assertEqual(r["search_status"],"not_configured")
    self.assertIn("oluşturulmadı",research_draft("Python",r,nope))
 def test_no_private_url_or_redirect(self):
    with patch.dict(os.environ,{"DNZ_SEARCH_ENABLED":"1","DNZ_SEARCH_API_KEY":"fake"}):
        r=report("Python",lambda *a,**k:{"web":{"results":[{"url":"https://127.0.0.1/private","title":"private"},{"url":"https://host.internal/private","title":"internal"},{"url":"https://docs.python.org@127.0.0.1/private","title":"bad"},{"url":"https://docs.python.org/3/library/json.html?x=1","title":"query"}]}},lambda u: self.fail("unsupported URL read"))
    self.assertEqual(len(r["sources"]),1);self.assertEqual(r["sources"][0]["status"],"snippet_only")
 def test_worker_routes(self):
    with patch.object(worker,"research_report",return_value={"query":"Python","retrieved_at":"now","search_status":"ok","sources":[]}):
        self.assertIn("Araştırma raporu",worker.execute("research_pro","Python"))
