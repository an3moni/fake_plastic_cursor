from flask import Flask
from fpc_flask import FpcFlask

app = Flask(__name__)

captcha = FpcFlask(app)


@app.route("/only-humans")
@captcha.required
def only_humans():
    return "Hello human"


@app.route("/")
def main():
    return "Hello everyone  "
