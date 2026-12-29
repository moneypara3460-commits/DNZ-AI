import tempfile,sqlite3,unittest,json,hashlib
from pathlib import Path
from project_v4 import asset_mesh,create_python,refresh,repair,check_repair,get_project
class Projects(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
    def db(self):
        c=sqlite3.connect(Path(self.tmp.name)/"db.sqlite");c.row_factory=sqlite3.Row;return c
    def test_assets(self):
        for shape in ("cube","pyramid","cylinder"):
            a=asset_mesh(shape)
            self.assertEqual(a["sha256"],hashlib.sha256(a["content"].encode()).hexdigest())
            for line in a["content"].splitlines():
                if line.startswith("f "):self.assertTrue(all(1<=int(i)<=a["vertices"] for i in line.split()[1:]))
        with self.assertRaises(ValueError):asset_mesh("../foo")
    def test_lifecycle(self):
        files={"main.py":"def add(a,b): return a+b","test_main.py":"def test_add(): pass","README.md":"example"}
        x=create_python(self.db,"calculator",lambda *a:json.dumps(files),lambda f:{"branch":"dnz/python-"+"a"*16,"commit":"a"*40})
        self.assertEqual(x["state"],"pending_ci")
        ident=x["id"]
        with self.assertRaises(ValueError):repair(self.db,ident,None)
        with self.assertRaises(ValueError):refresh(self.db,ident,lambda b:{"commit":"b"*40,"status":"failed"})
        self.assertEqual(refresh(self.db,ident,lambda b:{"branch":b,"commit":"a"*40,"status":"failed"})["state"],"failed")
        self.assertEqual(repair(self.db,ident,None,lambda b,m:{"status":"candidate_created"})["state"],"repair_pending")
        self.assertEqual(check_repair(self.db,ident,lambda b:{"status":"generated_tests_passed","tests_preserved":True})["state"],"repair_verified")
    def test_no_duplicate_write(self):
        count=[]
        files={"main.py":"def f(): return 1","test_main.py":"def test_f(): pass","README.md":"fixture"}
        def save(f):count.append(f);raise RuntimeError("lost response")
        with self.assertRaises(RuntimeError):create_python(self.db,"project",lambda *a:json.dumps(files),save)
        self.assertEqual(len(count),1)
if __name__=="__main__":unittest.main()
