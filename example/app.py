import base64
import random
import time
from math import sqrt

import joblib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from flask import Flask, make_response, redirect, render_template, request, url_for

from fake_plastic_cursor.train import session_features, trajectory_features

app = Flask(__name__, static_folder="static", static_url_path="/static")

MIN_SEPARATION = 20
NUMBER_OF_MOVEMENTS = 5
EXPIRATION_TIME_MIN = 1
MIN_MOVEMENT_STRAIGHNESS = 0.8
private_key = Ed25519PrivateKey.generate()
public_key = private_key.public_key()
model = joblib.load("../mouse_classifier.joblib")


def detect(movement, model):
    features = session_features([movement]).reshape(1, -1)

    probabilities = model.predict_proba(features)[0]

    return probabilities


def movement_matches_buttons(movements, positions, sizes):
    # accumulate movements
    accumulated_x = []
    accumulated_y = []
    for m in movements:
        accumulated_y.append(0)
        accumulated_x.append(0)
        for n in m:
            accumulated_x[-1] += n[1]
            accumulated_y[-1] += n[2]
        accumulated_y[-1] = accumulated_y[-1] / sizes[0] * 100
        accumulated_x[-1] = accumulated_x[-1] / sizes[0] * 100
    # print(accumulated_x, accumulated_y)

    for i in range(1, len(movements)):
        should_have_moved_x = positions[i][0] - positions[i - 1][0]
        should_have_moved_y = positions[i][1] - positions[i - 1][1]
        # print(i, accumulated_x[i], accumulated_y[i], should_have_moved_x, should_have_moved_y)
        if (
            accumulated_x[i] + sizes[1] > should_have_moved_x
            and accumulated_x[i] < should_have_moved_x + sizes[1]
        ) and (
            accumulated_y[i] + sizes[1] > should_have_moved_y
            and accumulated_y[i] < should_have_moved_y + sizes[1]
        ):
            continue
        else:
            return False

    return True


@app.route("/only-humans")
def only_humans():
    if not request.remote_addr:
        return "IP needed to bind permission cookie"
    if "fpc_sign" not in request.cookies or "fpc_message" not in request.cookies:
        return redirect(url_for("widget"))
    try:
        recovered_sign = base64.b64decode(
            request.cookies.get("fpc_sign") or "", validate=True
        )
        recovered_message = base64.b64decode(
            request.cookies.get("fpc_message") or "", validate=True
        )
    except:
        return "Error, the cookies were in an invalid format"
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
    if not request.remote_addr:
        return "IP needed to bind permission cookie"
    if not request.is_json:
        return "Expecting a JSON body"
    data = request.json
    if "movements" not in data or "size" not in data:
        return "Expected 'movements', 'positions' and 'size' keys in JSON body"

    # verify positions are the given ones
    try:
        recovered_sign = base64.b64decode(
            request.cookies.get("fpc_pos_sign") or "", validate=True
        )
        recovered_message = base64.b64decode(
            request.cookies.get("fpc_pos") or "", validate=True
        )

        if recovered_message.decode("utf-8").split(";")[1] != request.remote_addr:
            return "The positions were signed with another ip attached to them"

        public_key.verify(recovered_sign, recovered_message)

    except:
        return "Error, the positions in the body are not signed by the server"

    # verify movements match positions
    pos = eval(recovered_message.decode("utf-8").split(";")[0])
    mov = data["movements"]
    if not movement_matches_buttons(mov, pos, data["size"]):
        return "These movements do not match the positions given by the server"

    # detect if movements are not straight enough
    for m in mov:
        features = trajectory_features(m)
        if features[4] < MIN_MOVEMENT_STRAIGHNESS:
            return "Some movements were overcomplicated, please try to make straighter lines"
    # detect humanity in movements
    human_score = 0

    try:
        for m in mov:
            detection = detect(m, model)
            human_score += detection[0] - detection[1]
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
    if not request.remote_addr:
        return "IP needed to bind permission cookie"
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
    response = make_response(render_template("widget.html", positions=str(positions)))
    positions_message = (str(positions) + ";" + request.remote_addr).encode("utf-8")
    response.set_cookie(
        "fpc_pos",
        value=base64.b64encode(positions_message).decode("ascii"),
        secure=True,
        httponly=True,
        samesite="Lax",
        path="/",
    )
    response.set_cookie(
        "fpc_pos_sign",
        value=base64.b64encode(private_key.sign(positions_message)).decode("ascii"),
        secure=True,
        httponly=True,
        samesite="Lax",
        path="/",
    )
    return response


@app.route("/")
def main():
    return redirect(url_for("widget"))
