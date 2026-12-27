"""Actual local HTTP worker smoke, used against the running container in CI."""
import os,json,time,uuid,hashlib,sys
from urllib.request import Request,urlopen
from urllib.error import HTTPError
base="http://127.0.0.1:8080"
token=os.environ["DNZ_AGENT_TOKEN"]
def call(path,body=None,auth=True):
    h={"Content-Type":"application/json"}
    if auth:h["Authorization"]="Bearer "+token
    with urlopen(Request(base+path,headers=h,data=None if body is None else json.dumps(body).encode()),timeout=5) as r:return json.loads(r.read())
for _ in range(30):
    try:
        assert call("/v1/dnz/health")["service"]=="dnz-agent-v3";break
    except Exception:time.sleep(1)
else:raise RuntimeError("worker not ready")
try:
    call("/v1/dnz/health",auth=False)
    raise AssertionError("unauthenticated access")
except HTTPError as e:assert e.code==401
if len(sys.argv)>1:
    j=call("/v1/dnz/jobs/"+sys.argv[1]);assert j["status"]=="completed";print("durable job verified after restart");sys.exit(0)
body={"kind":"game","prompt":"uzay oyunu","request_id":str(uuid.uuid4())}
j=call("/v1/dnz/jobs",body)
assert call("/v1/dnz/jobs",body)["id"]==j["id"]
for _ in range(40):
    row=call("/v1/dnz/jobs/"+j["id"])
    if row["status"]=="completed":
        result=json.loads(row["result"])
        assert result["sha256"]==hashlib.sha256(result["content"].encode()).hexdigest()
        assert result["format"]=="dnz-game-v1"
        assert "runtime_test" in result["stages"] and "passed" in result["verification"]
        assert result["store_preflight"]["status"]=="not_uploaded"
        game_id=j["id"];break
    if row["status"]=="failed":raise RuntimeError("game task failed")
    time.sleep(.5)
else:raise RuntimeError("job timeout")

app=call("/v1/dnz/jobs",{"kind":"app","prompt":"bütçe hesaplayıcı","request_id":str(uuid.uuid4())})
for _ in range(40):
    row=call("/v1/dnz/jobs/"+app["id"])
    if row["status"]=="completed":
        result=json.loads(row["result"])
        assert result["format"]=="dnz-app-v1"
        assert result["sha256"]==hashlib.sha256(result["content"].encode()).hexdigest()
        assert "runtime_test" in result["stages"] and result["published"] is False
        print(game_id);break
    if row["status"]=="failed":raise RuntimeError("app task failed")
    time.sleep(.5)
else:raise RuntimeError("app job timeout")
