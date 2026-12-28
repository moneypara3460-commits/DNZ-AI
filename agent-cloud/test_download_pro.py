import unittest, hashlib, base64, json
from unittest.mock import patch
from download_pro import download, LIMIT
import worker

URL = "https://docs.python.org/3/library/json.html"

class DownloadTests(unittest.TestCase):
    def test_integrity(self):
        data = b'{"hello":"world"}'
        result = download(URL, lambda u: ("application/json", data))
        self.assertEqual(base64.b64decode(result["content_base64"]), data)
        self.assertEqual(result["sha256"], hashlib.sha256(data).hexdigest())
        self.assertEqual(result["size"], len(data))
        self.assertFalse(result["executed"])

    def test_rejected_urls(self):
        for url in ("https://127.0.0.1/3/a", "https://evil.org/3/a", URL+"?token=x", "http://docs.python.org/3/a"):
            with self.assertRaises(ValueError):
                download(url, lambda u: self.fail("network must not be called"))

    def test_rejected_content(self):
        for mime, data in (("text/html", b"<html>"), ("text/plain", b"x"*(LIMIT+1)), ("text/plain", b""), ("text/plain", b"\x00"), ("text/plain", b"\xff")):
            with self.assertRaises(ValueError):
                download(URL, lambda u: (mime, data))

    def test_route(self):
        self.assertIn("download_pro", worker.KINDS)
        self.assertNotIn("download_pro", worker.RESUMABLE)
        with patch.object(worker, "download", return_value={"executed":False}) as mock:
            self.assertFalse(json.loads(worker.execute("download_pro", URL))["executed"])
            mock.assert_called_once_with(URL)
