import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie'
import type { FpcInstanceOptions } from 'fpc_js';
import { FpcInstance } from "fpc_js";

export type FpcHonoOptions = FpcInstanceOptions & {
  COOKIES_ARE_PRIVATE?: boolean
}

export class FpcHono {
  fingerprintFn: (req: Context) => string;
  COOKIES_ARE_PRIVATE: boolean
  instance: FpcInstance

  constructor(model: object, fingerprint_fn: (req: Context) => string, options: FpcHonoOptions={}) {
    this.instance = new FpcInstance(model, options);
    this.COOKIES_ARE_PRIVATE = options.COOKIES_ARE_PRIVATE || true;
    this.fingerprintFn = fingerprint_fn;
  }

  checkCaptchaVerified(c: Context): boolean {
    let fpc_sign = getCookie(c, 'fpc_sign');
    let fpc_message = getCookie(c, 'fpc_message');
    if (!(fpc_sign) || !(fpc_message)) {
      throw "Error: cookies missing"
    }
    let recovered_message: string, recovered_sign: Uint8Array
    try{
        recovered_sign = Uint8Array.fromBase64(
            fpc_sign
        )
        recovered_message = atob(
            fpc_message
        )
      //console.log("Cookies recieved on humans: ", recovered_sign, recovered_message)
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

  prepareWidget(c: Context, widget_page_template: string): Response {
        let computed = this.instance.prepareWidget(this.fingerprintFn(c))
        setCookie(c, 'fpc_pos', btoa(computed.cookies.fpc_pos), {
            secure: this.COOKIES_ARE_PRIVATE,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: 'lax',
            path: '/',
        });
        setCookie(c,
            "fpc_pos_sign",
            computed.cookies.fpc_pos_sign,
            {
                secure: this.COOKIES_ARE_PRIVATE,
                httpOnly: this.COOKIES_ARE_PRIVATE,
                sameSite: "lax",
                path:"/",
            }
        )

        return c.html(widget_page_template.replace("{{ positions }}", JSON.stringify(computed.positions)))
  }

  async widgetVerify(c: Context) {
      let data = await c.req.json()
      let fpc_pos_sign = getCookie(c, 'fpc_pos_sign')
      let fpc_pos = getCookie(c, 'fpc_pos')
      if (!(fpc_pos_sign) || !(fpc_pos)) {
        throw "Cookies missing"
      }

      if (!("movements" in data) || !("size" in data)) {
        throw "Expected 'movements', 'positions' and 'size' keys in JSON body"
      }
      // verify positions are the given ones
      let recovered_message: string, recovered_sign: Uint8Array;
      try {
        recovered_sign = Uint8Array.fromBase64(
          fpc_pos_sign
        )
        recovered_message = atob(
          fpc_pos
        )
      } catch (e) {
        //console.log(e)
        throw "Error, incorrect cookie format: " + e;
      }
    let computed;

      // verify movements match positions
      //this should be recovered_message.decode("utf-8")
    let pos = JSON.parse(recovered_message.split(";")[0] || "[]")
    try {
      computed = this.instance.widgetVerify(recovered_message, recovered_sign, data["movements"], pos, data["size"], this.fingerprintFn(c))
    }
    catch (e) {
      return c.text("Error: "+e)
    }
      if (computed.human_score > 0) {
        setCookie(c,
          "fpc_sign",
          computed.cookies.fpc_sign,
          {
            secure: this.COOKIES_ARE_PRIVATE,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
        setCookie(c,
          "fpc_message",
          btoa(computed.cookies.fpc_message),
          {
            secure: this.COOKIES_ARE_PRIVATE,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
        //console.log("Cookies sent on widget-verify: ", computed.cookies.fpc_sign, computed.cookies.fpc_message)
      }
      return c.text(computed.human_score.toString())
  }
}

export default { FpcHono }
