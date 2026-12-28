import type { Request, Response } from "express";
import type { FpcInstanceOptions } from 'fpc_js';
import { FpcInstance } from "fpc_js";

export type FpcExpressOptions = FpcInstanceOptions & {
  COOKIES_ARE_PRIVATE?: boolean
}

export class FpcExpress {
  fingerprintFn: (req: Request) => string;
  COOKIES_ARE_PRIVATE: boolean
  instance: FpcInstance

  constructor(model: object, fingerprint_fn: (req: Request) => string, options: FpcExpressOptions={}) {
    this.instance = new FpcInstance(model, options);
    this.COOKIES_ARE_PRIVATE = options.COOKIES_ARE_PRIVATE || true;
    this.fingerprintFn = fingerprint_fn;
  }

  checkCaptchaVerified(req: Request): boolean {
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
      return this.instance.checkCaptchaVerified(recovered_sign, recovered_message);
    }
    catch(e){
        throw e
    }
  }

  prepareWidget(req: Request, res:  Response, widget_page_template: string) {
        let computed = this.instance.prepareWidget(this.fingerprintFn(req))
        res.cookie('fpc_pos', btoa(computed.cookies.fpc_pos), {
            secure: true,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: 'lax',
            path: '/',
        });
        res.cookie(
            "fpc_pos_sign",
            computed.cookies.fpc_pos_sign,
            {
                secure: true,
                httpOnly: this.COOKIES_ARE_PRIVATE,
                sameSite: "lax",
                path:"/",
            }
        )

        res.send(widget_page_template.replace("{{ positions }}", JSON.stringify(computed.positions)))
  }

  widgetVerify(req: Request, res: Response) {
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
    let computed;

      // verify movements match positions
      //this should be recovered_message.decode("utf-8")
    let pos = JSON.parse(recovered_message.split(";")[0] || "[]")
    try {
      computed = this.instance.widgetVerify(recovered_message, recovered_sign, data["movements"], pos, data["size"], this.fingerprintFn(req))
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
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
        res.cookie(
          "fpc_message",
          btoa(computed.cookies.fpc_message),
          {
            secure: true,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
      }
      res.send(computed.human_score.toString())
  }
}

export default { FpcExpress }
