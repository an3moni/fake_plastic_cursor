import joblib
from flask import Flask, make_response, redirect, render_template, request, url_for
from example.fpc_flask import FpcFlask

app = Flask(__name__, static_folder="static", static_url_path="/static")

MIN_SEPARATION = 20
NUMBER_OF_MOVEMENTS = 5
EXPIRATION_TIME_MIN = 1
MIN_MOVEMENT_STRAIGHNESS = 0.8
model = joblib.load("../mouse_classifier.joblib")
captcha = FpcFlask(
    min_separation=MIN_SEPARATION,
    movement_count=NUMBER_OF_MOVEMENTS,
    expiration_time_min=EXPIRATION_TIME_MIN,
    min_straighness=MIN_MOVEMENT_STRAIGHNESS,
    private_key=None,
    model=model,
)


@app.route("/only-humans")
def only_humans():

    if captcha.check_capcha_verified(request):
        return "Hello human"
    else:
        return redirect(url_for("widget"))


@app.post("/widget-verify")
def widget_verify():
    return captcha.process_widget_callback(request)


@app.route("/widget")
def widget():
    resp = captcha.prepare_widget(request, "widget.html")

    return resp


@app.route("/")
def main():
    return redirect(url_for("widget"))
