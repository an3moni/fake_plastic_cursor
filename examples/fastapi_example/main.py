from fastapi import Depends, FastAPI, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fpc_fastapi import FpcFastapi

app = FastAPI()
captcha = FpcFastapi()
captcha.install(app)


@app.get("/")
def read_root():
    return {"Hello": "World"}


@app.get("/only-humans", dependencies=[Depends(captcha.depend)])
def only_humans(request: Request):
    return "Hello human"
