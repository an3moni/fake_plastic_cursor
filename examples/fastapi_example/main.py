from fastapi import FastAPI, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fpc_fastapi import FpcFastapi

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.get("/")
def read_root():
    return {"Hello": "World"}


def get_fingerprint(r: Request):
    return r.client.host if r.client else "::"


captcha = FpcFastapi(None, get_fingerprint)


@app.get("/only-humans")
def only_humans(request: Request):
    if captcha.check_capcha_verified(request):
        return "Hello human"
    else:
        return "Not authorized"


@app.get("/widget")
def widget(request: Request):
    resp = captcha.prepare_widget(request, templates)

    return resp


@app.post("/widget-verify")
async def widget_verify(request: Request):
    return await captcha.process_widget_callback(request)
