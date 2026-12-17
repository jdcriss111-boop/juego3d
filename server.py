from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class GameRequestHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
    }


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    handler = lambda *args, **kwargs: GameRequestHandler(
        *args, directory=str(root), **kwargs
    )
    server = ThreadingHTTPServer(("127.0.0.1", 8000), handler)
    print("Servidor iniciado en http://localhost:8000")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
