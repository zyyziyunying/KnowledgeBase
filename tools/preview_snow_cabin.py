"""Local preview. Expose just one optional GLB outside the weather directory."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / "knowledge/game/weather"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--port", type=int, default=8828)
    args = parser.parse_args()
    model = args.model
    if model and (not model.is_file() or model.suffix.lower() != ".glb"):
        parser.error("Provide a single local .glb file")

    class Preview(SimpleHTTPRequestHandler):
        def __init__(self, *values):
            super().__init__(*values, directory=str(ROOT))

        def send_head(self):
            if urlsplit(self.path).path == "/accumulation/reference.glb" and model:
                f = model.open("rb")
                self.send_response(200)
                self.send_header("Content-Type", "model/gltf-binary")
                self.send_header("Content-Length", str(model.stat().st_size))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Cross-Origin-Resource-Policy", "same-origin")
                self.end_headers()
                return f
            return super().send_head()

    host = "127.0.0.1"
    with ThreadingHTTPServer((host, args.port), Preview) as httpd:
        suffix = "?model=local" if model else ""
        print(f"http://{host}:{args.port}/accumulation/冬屋积雪实验.html{suffix}", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
