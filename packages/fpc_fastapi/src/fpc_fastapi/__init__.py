import base64
import random
import time
from collections.abc import Callable
from math import sqrt

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import Request, Response
from fastapi.templating import Jinja2Templates
from fpc_py import FpcInstance

COOKIES_ARE_PRIVATE = True


class FpcFastapi:
    def __init__(
        self,
        model,
        fingerprint_fn: Callable[[Request], str],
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
        self.fingerprint_fn = fingerprint_fn

    def check_capcha_verified(self, r: Request):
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
            self.fingerprint_fn(r), recovered_sign, recovered_message
        )

    async def process_widget_callback(self, r: Request):
        try:
            data = await r.json()
        except:
            return "Error, request body is not json."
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
                self.fingerprint_fn(r),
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
            resp = Response(computed["message"])
            resp.set_cookie(
                "fpc_sign",
                value=base64.b64encode(computed["cookies"]["fpc_sign"]).decode("ascii"),
                secure=True,
                httponly=COOKIES_ARE_PRIVATE,
                samesite="lax",
                path="/",
            )
            resp.set_cookie(
                "fpc_message",
                value=base64.b64encode(computed["cookies"]["fpc_message"]).decode(
                    "ascii"
                ),
                secure=True,
                httponly=COOKIES_ARE_PRIVATE,
                samesite="lax",
                path="/",
            )
            return resp
        else:
            return computed["message"]

    def prepare_widget(self, r: Request, templates: Jinja2Templates):
        computed = self.instance.prepare_widget(self.fingerprint_fn(r))
        response = templates.TemplateResponse(
            request=r,
            name="widget.html",
            context={"positions": computed["positions"]},
        )
        response.set_cookie(
            "fpc_pos",
            value=base64.b64encode(computed["cookies"]["fpc_pos"]).decode("ascii"),
            secure=True,
            httponly=COOKIES_ARE_PRIVATE,
            samesite="lax",
            path="/",
        )
        response.set_cookie(
            "fpc_pos_sign",
            value=base64.b64encode(computed["cookies"]["fpc_pos_sign"]).decode("ascii"),
            secure=True,
            httponly=COOKIES_ARE_PRIVATE,
            samesite="lax",
            path="/",
        )
        return response
