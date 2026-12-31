import { Router, type Request, type Response } from "express";
import type { FpcInstanceOptions } from 'fpc_js';
import { FpcInstance } from "fpc_js";
import widget_template from "./widget.html" with { type: "text" }

export type FpcExpressOptions = FpcInstanceOptions & {
  COOKIES_ARE_PRIVATE?: boolean
}

function fingerprintFn(req){
  return req.ip;
}

export function installFpc(options: FpcExpressOptions={}) {
  const router = Router()
  let instance = new FpcInstance(null,options);
  let COOKIES_ARE_PRIVATE = options.COOKIES_ARE_PRIVATE || true;

  router.get("/fpc_widget", (req: Request, res:  Response) =>  {
        let computed = instance.prepareWidget(fingerprintFn(req))
        res.cookie('fpc_pos', btoa(computed.cookies.fpc_pos), {
            secure: true,
            httpOnly: COOKIES_ARE_PRIVATE,
            sameSite: 'lax',
            path: '/',
        });
        res.cookie(
            "fpc_pos_sign",
            computed.cookies.fpc_pos_sign,
            {
                secure: true,
                httpOnly: COOKIES_ARE_PRIVATE,
                sameSite: "lax",
                path:"/",
            }
        )

        res.send(widget_template.toString().replace("{{ positions }}", JSON.stringify(computed.positions)))
  })
  router.post("/fpc_verify", (req: Request, res: Response) => {
      let data = req.body

      if (!("fpc_pos_sign" in req.cookies) || !("fpc_pos" in req.cookies)) {
        throw "Cookies missing"
      }

      if (!("movements" in data) || !("size" in data)) {
        throw "Expected 'movements', 'positions' and 'size' keys in JSON body"
      }
      // verify positions are the given ones
      let recovered_message: string, recovered_sign: Uint8Array;
      try {
        recovered_sign = Uint8Array.fromBase64(
          req.cookies["fpc_pos_sign"]
        )
        recovered_message = atob(
          req.cookies["fpc_pos"]
        )
      } catch (e) {
        console.log(e)
        throw "Error, incorrect cookie format: " + e;
      }
    let computed: {human_score: number, cookies: {fpc_message: string, fpc_sign: string}};

      // verify movements match positions
      //this should be recovered_message.decode("utf-8")
    let pos = JSON.parse(recovered_message.split(";")[0] || "[]")
    try {
      computed = instance.widgetVerify(recovered_message, recovered_sign, data["movements"], pos, data["size"], fingerprintFn(req))
    }
    catch (e) {
      res.send(e)
    }
      if (computed.human_score > 0) {
        res.cookie(
          "fpc_sign",
          computed.cookies.fpc_sign,
          {
            secure: true,
            httpOnly: COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
        res.cookie(
          "fpc_message",
          btoa(computed.cookies.fpc_message),
          {
            secure: true,
            httpOnly: COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
      }
      res.send(computed.human_score.toString())
  })

  function verifyProof(req: Request): boolean {
    if (!("fpc_sign" in req.cookies) || !("fpc_message" in req.cookies)){
      throw "Error: cookies missing"
    }
    let recovered_message: string, recovered_sign: Uint8Array
    try{
        recovered_sign = Uint8Array.fromBase64(
            req.cookies["fpc_sign"]
        )
        recovered_message = atob(
            req.cookies["fpc_message"]
        )
    }
    catch(e){
        throw "Error, when parsing the cookies (invalid format?): " + e
    }
    try {
      return instance.checkCaptchaVerified(recovered_sign, recovered_message);
    }
    catch(e){
        throw e
    }
  }

  function requireVerified(req, res, next) {
      Promise.resolve(verifyProof(req))
        .then((ok) => {
          if (!ok) return res.redirect(302, "/fpc_widget");

          req.fpc = { verified: true };
          next();
        })
        .catch(next);
    }

    function requestIsVerified(req) {
      return req.fpc?.verified === true;
    }

    return { router, requireVerified, requestIsVerified };

}

export default { installFpc }
