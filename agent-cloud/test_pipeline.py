import unittest, hashlib, subprocess
from game_pipeline import make_game
class PipelineTests(unittest.TestCase):
    def test_one_task_actual_runtime(self):
        result=make_game("korku oyunu")
        self.assertEqual(result["title"],"Karanlık Koridor")
        self.assertEqual(result["sha256"],hashlib.sha256(result["content"].encode()).hexdigest())
        self.assertIn("runtime_test",result["stages"])
        self.assertIn("passed",result["verification"])
        self.assertEqual(result["store_preflight"]["status"],"not_uploaded")
    def test_research_failure_falls_back(self):
        def fail(_):raise RuntimeError("offline")
        result=make_game("uzay oyunu",lookup=fail)
        self.assertEqual(result["title"],"Galaksi Kaçışı")
        self.assertIn("erişilemedi",result["research_notes"][0])
