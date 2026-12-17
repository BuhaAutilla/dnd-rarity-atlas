"""Run the interaction checks against a temporary copy of the published site."""
import os
import shutil
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory


def main():
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        web = root / "site"
        tests = Path(__file__).resolve().parent
        shutil.copytree(tests.parent / "docs", web)
        shutil.copyfile(tests / "browser.html", web / "browser.html")
        handler = partial(SimpleHTTPRequestHandler, directory=str(web))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            url = f"http://127.0.0.1:{server.server_port}/browser.html"
            if "--serve" in sys.argv:
                print(url, flush=True)
                server.serve_forever()
                return
            chrome = os.environ.get("CHROME_BIN") or shutil.which("google-chrome") or shutil.which("chromium")
            if not chrome:
                raise SystemExit("Set CHROME_BIN to a Chrome or Chromium executable.")
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                check = subprocess.run([
                    chrome, "--headless", "--no-first-run", f"--user-data-dir={root / 'profile'}",
                    "--virtual-time-budget=20000", "--dump-dom", url,
                ], capture_output=True, encoding="utf-8", errors="replace", timeout=60)
            finally:
                server.shutdown()
            result = check.stdout.partition("<pre")[2].partition("</pre>")[0]
            if check.returncode or 'data-result="pass"' not in result:
                raise SystemExit(result or check.stderr or "Interaction checks timed out")
            print(result.partition(">")[2])


if __name__ == "__main__":
    main()
