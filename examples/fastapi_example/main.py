from fastapi import Depends, FastAPI
from fpc_fastapi import FpcFastapi

app = FastAPI()
captcha = FpcFastapi()
captcha.install(app)


@app.get("/")
def read_root():
    return {"Hello": "World"}


@app.get("/only-humans", dependencies=[Depends(captcha.depend)])
def only_humans(request):
    return "Hello human"
