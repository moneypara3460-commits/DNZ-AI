import tempfile, unittest, pathlib, uuid
import worker
class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();worker.DB=str(pathlib.Path(self.temp.name)/"jobs.db");worker.init()
    def tearDown(self):self.temp.cleanup()
    def request(self,kind="research",prompt="Godot"):
        return {"kind":kind,"prompt":prompt,"request_id":str(uuid.uuid4())}
    def test_persistence_and_retry(self):
        r=self.request();j=worker.submit(r)
        self.assertEqual(worker.submit(r)["id"],j["id"])
        self.assertTrue(worker.work_once(lambda k,p:"verified result"))
        self.assertEqual(worker.get(j["id"])["result"],"verified result")
    def test_failure_and_cancellation(self):
        j=worker.submit(self.request());worker.get(j["id"],True)
        self.assertFalse(worker.work_once());self.assertEqual(worker.get(j["id"])["status"],"cancelled")
        j=worker.submit(self.request());worker.work_once(lambda k,p:1/0)
        self.assertEqual(worker.get(j["id"])["status"],"failed")
    def test_validation(self):
        for r in [self.request("shell"),self.request(prompt="password"),{**self.request(),"url":"http://localhost"}]:
            with self.assertRaises(ValueError):worker.submit(r)
    def test_history_and_branch_validation(self):
        j=worker.submit(self.request())
        self.assertEqual(worker.history(),[{"id":j["id"],"kind":"research","status":"queued"}])
        with self.assertRaises(ValueError):worker.submit(self.request("github_build","main"))
        worker.submit(self.request("github_build","dnz/generated-0123456789abcdef"))
        self.assertEqual(len(worker.history()),2)
    def test_readonly_research(self):
        seen=[]
        def fetch(u):
            seen.append(u)
            return {"query":{"pages":{"1":{"title":"Godot","extract":"Engine"}}}}
        self.assertIn("https://tr.wikipedia.org/wiki/Godot",worker.research("Godot",fetch))
        self.assertTrue(seen[0].startswith("https://tr.wikipedia.org/w/api.php?"))
    def test_resume_only_safe_reads_once(self):
        read=worker.submit(self.request("github_projects","list"))
        write=worker.submit(self.request("github_branch","uzay"))
        with worker.db() as c:c.execute("UPDATE jobs SET status='running',attempts=1")
        worker.init()
        self.assertEqual(worker.get(read["id"])["status"],"queued")
        self.assertEqual(worker.get(write["id"])["status"],"failed")
        with worker.db() as c:c.execute("UPDATE jobs SET status='running',attempts=2 WHERE id=?",(read["id"],))
        worker.init()
        self.assertEqual(worker.get(read["id"])["status"],"failed")
if __name__=="__main__":unittest.main()
