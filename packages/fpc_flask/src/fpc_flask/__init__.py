import base64
import random
import time
from functools import wraps
from importlib import resources
from math import sqrt

import joblib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from flask import (
    Blueprint,
    Flask,
    abort,
    current_app,
    g,
    make_response,
    redirect,
    render_template,
    request,
    url_for,
)
from fpc_py import FpcInstance, movement_matches_buttons

COOKIES_ARE_PRIVATE = True
WIDGET_CONTENT = (resources.files(__package__) / "widget.html").read_text()


class FpcFlask:
    def __init__(
        self,
        app=None,
        model=None,
        min_separation: int = 20,
        movement_count: int = 5,
        expiration_time_min: float = 1.0,
        min_straighness: float = 0.8,
        private_key: Ed25519PrivateKey | None = None,
    ):
        self.instance = FpcInstance(
            model,
            min_separation,
            movement_count,
            expiration_time_min,
            min_straighness,
            private_key,
        )
        if app is not None:
            self.init_app(app)

    def init_app(self, app):
        bp = Blueprint("fpc_captcha", __name__)

        @bp.get("/fpc_widget")
        def prepare_widget():
            if not request.remote_addr:
                return "IP needed to bind permission cookie"
            computed = self.instance.prepare_widget(request.remote_addr)
            response = make_response(
                WIDGET_CONTENT.replace("{{ positions }}", str(computed["positions"]))
            )
            response.set_cookie(
                "fpc_pos",
                value=base64.b64encode(computed["cookies"]["fpc_pos"]).decode("ascii"),
                secure=True,
                httponly=COOKIES_ARE_PRIVATE,
                samesite="Lax",
                path="/",
            )
            response.set_cookie(
                "fpc_pos_sign",
                value=base64.b64encode(computed["cookies"]["fpc_pos_sign"]).decode(
                    "ascii"
                ),
                secure=True,
                httponly=COOKIES_ARE_PRIVATE,
                samesite="Lax",
                path="/",
            )
            return response

        @bp.post("/fpc_verify")
        def process_widget_callback():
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

                computed = self.instance.process_widget_callback(
                    request.remote_addr,
                    data["movements"],
                    data["size"],
                    recovered_sign,
                    recovered_message,
                )
            except:
                return "Error, the cookies are not b64 encoded"

            if "error" in computed:
                return computed["message"]
            elif "-" not in computed["message"]:
                resp = make_response(computed["message"])
                resp.set_cookie(
                    "fpc_sign",
                    value=base64.b64encode(computed["cookies"]["fpc_sign"]).decode(
                        "ascii"
                    ),
                    secure=True,
                    httponly=COOKIES_ARE_PRIVATE,
                    samesite="Lax",
                    path="/",
                )
                resp.set_cookie(
                    "fpc_message",
                    value=base64.b64encode(computed["cookies"]["fpc_message"]).decode(
                        "ascii"
                    ),
                    secure=True,
                    httponly=COOKIES_ARE_PRIVATE,
                    samesite="Lax",
                    path="/",
                )
                return resp
            else:
                return computed["message"]

        app.register_blueprint(bp)
        app.extensions["fpc_captcha"] = self

        @app.before_request
        def load_captcha_status():
            g.captcha_verified = self._valid_cookie(request)

    def _valid_cookie(self, r):
        if not r.remote_addr:
            return False
        if "fpc_sign" not in r.cookies or "fpc_message" not in r.cookies:
            return False
        try:
            recovered_sign = base64.b64decode(
                r.cookies.get("fpc_sign") or "", validate=True
            )
            recovered_message = base64.b64decode(
                r.cookies.get("fpc_message") or "", validate=True
            )
        except:
            return False
        return self.instance.check_capcha_verified(
            r.remote_addr, recovered_sign, recovered_message
        )

    def verified(self):
        return bool(getattr(g, "captcha_verified", False))

    def required(self, view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if not self.verified():
                return redirect(url_for("fpc_captcha.prepare_widget"))
            return view(*args, **kwargs)

        return wrapped
