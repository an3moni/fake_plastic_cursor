from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


def main():
    handler = partial(SimpleHTTPRequestHandler, directory="./web_dev")
    print("Starting dev server on http://localhost:8000")
    server = ThreadingHTTPServer(("127.0.0.1", 8000), handler)
    server.serve_forever()


if __name__ == "__main__":
    main()
