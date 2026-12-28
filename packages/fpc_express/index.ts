import { generateKeyPairSync, sign, verify } from "node:crypto";
import type { Request, Response } from "express";
import detect from './detect';

export function movement_matches_buttons(movements: [number, number][][], positions: [number, number][], sizes: [number, number]): boolean {
  // accumulate movements
  let accumulated_x: number[] = []
  let accumulated_y: number[] = []
  let ax: number;
  let ay: number;
  for (let m = 0; m < movements.length; m++){
    ay = 0;
    ax = 0;
    for (let n = 1; n < movements[m].length; n++) {
      ax += movements[m][n][1]
      ay += movements[m][n][2]
    }
    ay = ay / sizes[0] * 100;
    ax = ax / sizes[0] * 100;
    accumulated_x.push(ax)
    accumulated_y.push(ay)
  }
  // console.log(accumulated_x, accumulated_y)

  for (let i = 1; i < movements.length; i++) {
    let should_have_moved_x = positions[i][0] - positions[i - 1][0]
    let should_have_moved_y = positions[i][1] - positions[i - 1][1]
    // print(i, accumulated_x[i], accumulated_y[i], should_have_moved_x, should_have_moved_y)
    if ((
      accumulated_x[i] + sizes[1] > should_have_moved_x
      && accumulated_x[i] < should_have_moved_x + sizes[1]
    ) && (
        accumulated_y[i] + sizes[1] > should_have_moved_y
        && accumulated_y[i] < should_have_moved_y + sizes[1]
    )) {
      continue
    } else {
      return false
    }
  }
  return true
}

type FpcExpressOptions = {
  MIN_SEPARATION?: number
  NUMBER_OF_MOVEMENTS?: number
  EXPIRATION_TIME_MIN?: number
  MIN_MOVEMENT_STRAIGHNESS?: number
  COOKIES_ARE_PRIVATE?: boolean
  privateKey?: string
  publicKey?: string
}

export class FpcExpress{
  model: object
  MIN_SEPARATION: number
  NUMBER_OF_MOVEMENTS: number
  EXPIRATION_TIME_MIN: number
  MIN_MOVEMENT_STRAIGHNESS: number
  COOKIES_ARE_PRIVATE: boolean
  privateKey: string = ""
  publicKey: string = ""
  fingerprintFn: (req: Request) => string;

  constructor(model: object, fingerprint_fn: (req: Request) => string, options: FpcExpressOptions={}) {
    this.fingerprintFn = fingerprint_fn;
    this.model = model;
    this.MIN_SEPARATION = options.MIN_SEPARATION|| 20;
    this.NUMBER_OF_MOVEMENTS = options.NUMBER_OF_MOVEMENTS || 5
    this.EXPIRATION_TIME_MIN = options.EXPIRATION_TIME_MIN || 1
    this.MIN_MOVEMENT_STRAIGHNESS = options.MIN_MOVEMENT_STRAIGHNESS || 0.8
    this.COOKIES_ARE_PRIVATE = options.COOKIES_ARE_PRIVATE || true

    if (!(options.privateKey) || !(options.publicKey)) {
      let keyPair = generateKeyPairSync("ed25519", {
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
        publicKeyEncoding: { type: "spki", format: "pem" },
      });
      this.privateKey = keyPair.privateKey;
      this.publicKey = keyPair.publicKey
    }
    else {
      this.privateKey = options.privateKey
      this.publicKey = options.publicKey
    }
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
      if (
          Date.now() - parseFloat(recovered_message.split(",")[1])
          < 60 * 1000 * this.EXPIRATION_TIME_MIN && verify(null, recovered_message, this.publicKey, recovered_sign)
      ){
          return true
      }
      else{
          return false
      }
    }
    catch(e){
        throw e
    }
  }

  prepareWidget(req: Request, res:  Response, widget_page_template: string) {
    let positions: number[][] = []
        positions.push([Math.random() * 100, Math.random() * 100])
        let nx, ny
        while(positions.length < this.NUMBER_OF_MOVEMENTS){
            nx = Math.random() * 100
            ny = Math.random() * 100
            if (
                Math.sqrt((positions[positions.length-1][0] - nx) ** 2 + (positions[positions.length-1][1] - ny) ** 2)
                >= this.MIN_SEPARATION
            ){
                positions.push([nx, ny])
            }
        }
      let positions_message = JSON.stringify(positions) + ";" + this.fingerprintFn(req);
        res.cookie('fpc_pos', btoa(positions_message), {
            secure: true,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: 'lax',
            path: '/',
        });
        let signature = sign(
            null,
            positions_message,
            this.privateKey
        );

        res.cookie(
            "fpc_pos_sign",
            signature.toBase64(),
            {
                secure: true,
                httpOnly: this.COOKIES_ARE_PRIVATE,
                sameSite: "lax",
                path:"/",
            }
        )

        res.send(widget_page_template.replace("{{ positions }}", JSON.stringify(positions)))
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

        //this should be recovered_message.decode("utf-8")
        if ((recovered_message).split(";")[1] != this.fingerprintFn(req) || !(verify(null, recovered_message, this.publicKey, recovered_sign))) {
          throw "The positions were signed with another ip attached to them";
        }
      } catch (e) {
        console.log(e)
        throw "Error, the positions in the body are not signed by the server: " + e;
      }

      // verify movements match positions
      //this should be recovered_message.decode("utf-8")
      let pos = JSON.parse(recovered_message.split(";")[0] || "[]")
      let mov = data["movements"]
      if (!(movement_matches_buttons(mov, pos, data["size"]))) {
        throw "These movements do not match the positions given by the server"
      }

      // detect if movements are not straight enough
      for (let m in mov) {
        let features = detect.trajectoryFeatures(mov[m])
        if (features[4] < this.MIN_MOVEMENT_STRAIGHNESS) {
          throw "Some movements were overcomplicated, please try to make straighter lines."
        }
      }
      // detect humanity in movements
      let human_score = 0

      try {
        for (let m in mov) {
          let detection = detect.predictMovement(mov[m], this.model)
          human_score += detection[0] - detection[1]
        }
      }
      catch (e) {
        throw "Malformatted request: " + e
      }
      if (human_score > 0) {
        let message = (this.fingerprintFn(req) + "," + Date.now().toString())
        //console.log(message, extract_fingerprint(req))
        let signature = sign(null, message, this.privateKey)
        res.cookie(
          "fpc_sign",
          signature.toBase64(),
          {
            secure: true,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
        res.cookie(
          "fpc_message",
          btoa(message),
          {
            secure: true,
            httpOnly: this.COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path: "/",
          }
        )
      }
      res.send(human_score.toString())
  }
}

export default { FpcExpress, movement_matches_buttons }
