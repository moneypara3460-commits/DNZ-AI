import unittest,sqlite3,tempfile,json
from pathlib import Path
from engineer_v4 import run,parse_route,learn,recall
class EngineerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.calls=[]
    def db(self):
        c=sqlite3.connect(Path(self.tmp.name)/"test.sqlite")
        c.row_factory=sqlite3.Row
        return c
    def model(self,route):
        def answer(prompt,system,max_tokens):
            self.calls.append(("model",prompt))
            return json.dumps({"route":route}) if "Classify" in system else "yanıt"
        return answer
    def execute(self,kind,prompt):
        self.calls.append((kind,prompt))
        return "fixture"
    def test_memory(self):
        run("Merhaba",self.model("chat"),self.execute,self.db)
        run("Hatırlıyor musun?",self.model("chat"),self.execute,self.db)
        self.assertIn("Merhaba",self.calls[-1][1])
    def test_write_requires_explicit_request(self):
        run("GitHub projesi oluşturmak nasıl olur?",self.model("python"),self.execute,self.db)
        self.assertIn("code",[x[0] for x in self.calls])
        self.assertNotIn("python_project",[x[0] for x in self.calls])
    def test_research(self):
        self.assertEqual(run("Godot araştır",self.model("research"),self.execute,self.db),"fixture")
        self.assertIn("research_pro",[x[0] for x in self.calls])
    def test_game_is_plan_not_fake_delivery(self):
        self.assertIn("henüz uygulanmadı",run("GTA tarzı oyun yap",self.model("game"),self.execute,self.db))
        self.assertNotIn("game",[x[0] for x in self.calls])
    def test_evidence(self):
        learn(self.db,"Godot","Arama durumu: unavailable")
        self.assertIsNone(recall(self.db,"Godot"))
        learn(self.db,"Godot","Arama durumu: ok | tarih\nizinli teknik belge okundu")
        self.assertIn("teknik belge",recall(self.db,"Godot")["evidence"])
    def test_invalid_route(self):
        for raw in ('{"route":[]}','{"route":"shell"}','{"route":"chat","command":"x"}'):
            with self.assertRaises(ValueError):parse_route(raw)
if __name__=="__main__":unittest.main()
