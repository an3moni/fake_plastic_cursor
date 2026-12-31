import base64
from importlib import resources

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import FastAPI, HTTPException, Request, Response
from fpc_py import FpcInstance

COOKIES_ARE_PRIVATE = True

WIDGET_CONTENT = (resources.files(__package__) / "widget.html").read_text()


def fingerprint_fn(r: Request):
    return r.client.host if r.client else "::"


class FpcFastapi:
    def __init__(
        self,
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

    def install(self, app: FastAPI) -> None:
        app.add_api_route("/fpc_widget", self.widget, methods=["GET"])
        app.add_api_route("/fpc_verify", self.verify, methods=["POST"])

    async def is_verified(self, r: Request) -> bool:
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
            fingerprint_fn(r), recovered_sign, recovered_message
        )

    async def depend(self, request: Request):
        if not await self.is_verified(request):
            raise HTTPException(
                status_code=303,
                headers={"Location": "/fpc_widget?redirect=" + request.url.path},
            )

    async def verify(self, r: Request):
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
                fingerprint_fn(r),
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

    async def widget(self, r: Request):
        computed = self.instance.prepare_widget(fingerprint_fn(r))
        response = Response(
            WIDGET_CONTENT.replace("{{ positions }}", str(computed["positions"]))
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
