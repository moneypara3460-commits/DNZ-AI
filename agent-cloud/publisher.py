"""Operator-only Android Publisher draft uploader; never publish to production.
Uses an already-authorized Google OAuth access token supplied in the environment.
Dry-run is default; real execution requires explicit --upload and configured package/digest.
"""
import argparse, os, json, hashlib, re, zipfile
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.parse import quote
API="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
UPLOAD="https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/"
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):raise ValueError("redirect refused")
def transport(method,url,token,body=None,ctype="application/json"):
    req=Request(url,data=body,method=method,headers={"Authorization":"Bearer "+token,"Content-Type":ctype})
    with build_opener(NoRedirect).open(req,timeout=120) as r:
        return json.loads(r.read(1000000) or b"{}")
def draft(bundle,package,digest,token="",upload=False,send=transport):
    bundle=Path(bundle)
    if not re.fullmatch(r"[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){2,}",package):raise ValueError("package")
    if not bundle.is_file() or bundle.suffix!=".aab" or not 1<=bundle.stat().st_size<=100_000_000:raise ValueError("bundle")
    data=bundle.read_bytes()
    if hashlib.sha256(data).hexdigest()!=digest:raise ValueError("digest mismatch")
    with zipfile.ZipFile(bundle) as z:
        if "base/manifest/AndroidManifest.xml" not in z.namelist() or z.testzip():raise ValueError("invalid AAB")
        if upload and not any(n.startswith("META-INF/") and n.endswith((".RSA",".EC",".DSA")) for n in z.namelist()):raise ValueError("unsigned AAB")
    if not upload:return {"status":"dry_run","package":package,"sha256":digest,"published":False}
    if not token:raise ValueError("OAuth token missing")
    app=quote(package,safe="")
    edit=send("POST",API+app+"/edits",token,b"{}")["id"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}",edit):raise ValueError("edit ID")
    path=app+"/edits/"+edit
    try:
        version=send("POST",UPLOAD+path+"/bundles?uploadType=media",token,data,"application/octet-stream")["versionCode"]
        if not isinstance(version,int) or version<=0:raise ValueError("version")
        track=send("GET",API+path+"/tracks/internal",token)
        releases=track.get("releases",[])
        if releases:raise ValueError("existing internal releases; refusing overwrite")
        payload=json.dumps({"track":"internal","releases":[{"status":"draft","versionCodes":[str(version)]}]}).encode()
        send("PUT",API+path+"/tracks/internal",token,payload)
        # Validate only. Do not commit, change releases, or publish; user reviews in Console.
        send("POST",API+path+":validate",token,b"{}")
        return {"status":"uncommitted_validated_edit","edit_id":edit,"version_code":version,"published":False}
    except Exception:
        try:send("DELETE",API+path,token)
        except Exception:pass
        raise
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("bundle");p.add_argument("--upload",action="store_true");a=p.parse_args()
    try:print(json.dumps(draft(a.bundle,os.environ["DNZ_PLAY_PACKAGE"],os.environ["DNZ_PLAY_SHA256"],os.getenv("DNZ_PLAY_ACCESS_TOKEN",""),a.upload)))
    except Exception:raise SystemExit("Draft operation failed or is not configured. No publication requested.")

def version_status(send=transport):
    """Explicit read-only check of one operator-configured already-uploaded bundle."""
    package=os.getenv("DNZ_PLAY_PACKAGE","");version=os.getenv("DNZ_PLAY_VERSION_CODE","");token=os.getenv("DNZ_PLAY_ACCESS_TOKEN","")
    if not re.fullmatch(r"[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){2,}",package) or not re.fullmatch(r"[1-9][0-9]{0,9}",version) or int(version)>2100000000 or not token:
        return {"status":"not_configured","published":False}
    from urllib.error import HTTPError
    try:
        response=send("GET",API+quote(package,safe="")+"/generatedApks/"+version,token)
        if not isinstance(response.get("generatedApks"),list):return {"status":"unverified","published":False}
        return {"status":"metadata_verified","package":package,"version_code":int(version),"signing_groups":len(response["generatedApks"]),"publication_verified":False}
    except HTTPError as e:
        if e.code in (401,403,404):return {"status":"access_or_version_unavailable","published":False}
        raise
