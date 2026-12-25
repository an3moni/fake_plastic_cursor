import base64
import random
import time
from math import sqrt

import joblib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from flask import Flask, make_response, redirect, render_template, request, url_for

from fake_plastic_cursor.train import session_features

app = Flask(__name__)

MIN_SEPARATION = 20
NUMBER_OF_MOVEMENTS = 5
EXPIRATION_TIME_MIN = 1
private_key = Ed25519PrivateKey.generate()
public_key = private_key.public_key()
model = joblib.load("../mouse_classifier.joblib")


def detect(movement, model):
    features = session_features([movement]).reshape(1, -1)

    probabilities = model.predict_proba(features)[0]

    return probabilities


@app.route("/only-humans")
def only_humans():
    if not request.remote_addr:
        return "IP needed to bind permission cookie"
    if "fpc_sign" not in request.cookies or "fpc_message" not in request.cookies:
        return redirect(url_for("widget"))
    recovered_sign = base64.b64decode(
        request.cookies.get("fpc_sign") or "", validate=True
    )
    recovered_message = base64.b64decode(
        request.cookies.get("fpc_message") or "", validate=True
    )
    try:
        if (
            time.time() - float(recovered_message.decode("utf-8").split(",")[1])
            < 60 * EXPIRATION_TIME_MIN
        ):
            public_key.verify(recovered_sign, recovered_message)
            return "Hello human"
        else:
            return redirect(url_for("widget"))
    except:
        return redirect(url_for("widget"))


@app.post("/widget-verify")
def widget_verify():
    if not request.is_json:
        return "Expecting a JSON body"
    data = request.json
    if "movements" not in data:
        return "Expected 'movements' key in JSON body"
    mov = data["movements"]
    human_score = 0
    try:
        for m in mov:
            detection = detect(m, model)
            human_score += detection[0] - detection[1]
        if not request.remote_addr:
            return "IP needed to bind permission cookie"
        resp = make_response(str(human_score))
        if human_score > 0:
            message = (request.remote_addr + "," + str(time.time())).encode("utf-8")
            resp.set_cookie(
                "fpc_sign",
                value=base64.b64encode(private_key.sign(message)).decode("ascii"),
                secure=True,
                httponly=True,
                samesite="Lax",
                path="/",
            )
            resp.set_cookie(
                "fpc_message",
                value=base64.b64encode(message).decode("ascii"),
                secure=True,
                httponly=True,
                samesite="Lax",
                path="/",
            )
        return resp
    except:
        return "Malformatted request"


@app.route("/widget")
def widget():
    positions = []
    positions.append([random.random() * 100, random.random() * 100])
    while len(positions) < NUMBER_OF_MOVEMENTS:
        nx = random.random() * 100
        ny = random.random() * 100
        if (
            sqrt((positions[-1][0] - nx) ** 2 + (positions[-1][1] - ny) ** 2)
            >= MIN_SEPARATION
        ):
            positions.append([nx, ny])
    return render_template("widget.html", positions=str(positions))


@app.route("/")
def main():
    return redirect(url_for("widget"))
