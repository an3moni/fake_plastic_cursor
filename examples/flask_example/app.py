import joblib
from flask import Flask, make_response, redirect, render_template, request, url_for
from fpc_flask import FpcFlask

app = Flask(__name__)

MIN_SEPARATION = 20
NUMBER_OF_MOVEMENTS = 5
EXPIRATION_TIME_MIN = 1
MIN_MOVEMENT_STRAIGHNESS = 0.8
model = None  # joblib.load("../../mouse_classifier.joblib")
captcha = FpcFlask(app)


@app.route("/only-humans")
@captcha.required
def only_humans():
    return "Hello human"


@app.route("/")
def main():
    return "Hello everyone  "
