"""DOWNLOAD PRO: explicitly requested, bounded, inert technical text downloads."""
import hashlib, json, base64
from urllib.request import Request, build_opener
from browser_reader import allowed_url, NoRedirect

LIMIT = 65536

def fetch_text(url):
    if not allowed_url(url):
        raise ValueError("unsupported documentation URL")
    req = Request(url, headers={"User-Agent":"DNZAgent/3.0", "Accept":"text/plain, application/json"})
    with build_opener(NoRedirect).open(req, timeout=12) as response:
        mime = response.headers.get_content_type()
        if mime not in ("text/plain", "application/json"):
            raise ValueError("unsupported file type")
        return mime, response.read(LIMIT + 1)

def download(url, fetch=fetch_text):
    if not allowed_url(url):
        raise ValueError("unsupported documentation URL")
    mime, data = fetch(url)
    if mime not in ("text/plain", "application/json") or not isinstance(data, bytes) or not 0 < len(data) <= LIMIT:
        raise ValueError("invalid download")
    decoded = data.decode("utf-8", errors="strict")
    if any(ord(c) < 32 and c not in "\n\r\t" for c in decoded):
        raise ValueError("binary data")
    return {"format":"dnz-download-v1", "source":url, "name":"document.txt", "mime":mime,
            "size":len(data), "sha256":hashlib.sha256(data).hexdigest(),
            "content_base64":base64.b64encode(data).decode("ascii"), "executed":False}
