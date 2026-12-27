import base64
import random
import time
from math import sqrt

import joblib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from flask import Flask, make_response, redirect, render_template, request, url_for
from fake_plastic_cursor.train import session_features, trajectory_features
from example.fpc_instance import FpcInstance, movement_matches_buttons

COOKIES_ARE_PRIVATE = False


class FpcFlask:
    def __init__(
        self,
        min_separation: int = 20,
        movement_count: int = 5,
        expiration_time_min: float = 1.0,
        min_straighness: float = 0.8,
        private_key: Ed25519PrivateKey | None = None,
        model=joblib.load("../mouse_classifier.joblib"),
    ):
        self.instance = FpcInstance(
            min_separation,
            movement_count,
            expiration_time_min,
            min_straighness,
            private_key,
            model,
        )

    def check_capcha_verified(self, r):
        if not r.remote_addr:
            raise Exception("IP needed to bind permission cookie")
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
            raise Exception("Error, the cookies were in an invalid format")
        return self.instance.check_capcha_verified(
            r.remote_addr, recovered_sign, recovered_message
        )

    def process_widget_callback(self, r):
        if not r.remote_addr:
            return "IP needed to bind permission cookie"
        if not r.is_json:
            return "Expecting a JSON body"
        data = r.json
        if "movements" not in data or "size" not in data:
            return "Expected 'movements', 'positions' and 'size' keys in JSON body"

        # verify positions are the given ones
        try:
            recovered_sign = base64.b64decode(
                r.cookies.get("fpc_pos_sign") or "", validate=True
            )
            recovered_message = base64.b64decode(
                r.cookies.get("fpc_pos") or "", validate=True
            )

            computed = self.instance.process_widget_callback(
                r.remote_addr,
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
                value=base64.b64encode(computed["cookies"]["fpc_sign"]).decode("ascii"),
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

    def prepare_widget(self, r, path_to_widget_template):
        if not r.remote_addr:
            return "IP needed to bind permission cookie"
        computed = self.instance.prepare_widget(r.remote_addr)
        response = make_response(
            render_template(
                path_to_widget_template, positions=str(computed["positions"])
            )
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
            value=base64.b64encode(computed["cookies"]["fpc_pos_sign"]).decode("ascii"),
            secure=True,
            httponly=COOKIES_ARE_PRIVATE,
            samesite="Lax",
            path="/",
        )
        return response
