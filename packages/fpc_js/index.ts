import detect from "./detect.js";
import { getReleaseAssetPath } from "./model.ts";
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";

function movement_matches_buttons(
  movements: [number, number][][],
  positions: [number, number][],
  sizes: [number, number],
): boolean {
  // accumulate movements
  let accumulated_x: number[] = [];
  let accumulated_y: number[] = [];
  let ax: number;
  let ay: number;
  for (let m = 0; m < movements.length; m++) {
    ay = 0;
    ax = 0;
    for (let n = 1; n < movements[m].length; n++) {
      ax += movements[m][n][1];
      ay += movements[m][n][2];
    }
    ay = (ay / sizes[0]) * 100;
    ax = (ax / sizes[0]) * 100;
    accumulated_x.push(ax);
    accumulated_y.push(ay);
  }
  // console.log(accumulated_x, accumulated_y)

  for (let i = 1; i < movements.length; i++) {
    let should_have_moved_x = positions[i][0] - positions[i - 1][0];
    let should_have_moved_y = positions[i][1] - positions[i - 1][1];
    // print(i, accumulated_x[i], accumulated_y[i], should_have_moved_x, should_have_moved_y)
    if (
      accumulated_x[i] + sizes[1] > should_have_moved_x &&
      accumulated_x[i] < should_have_moved_x + sizes[1] &&
      accumulated_y[i] + sizes[1] > should_have_moved_y &&
      accumulated_y[i] < should_have_moved_y + sizes[1]
    ) {
      continue;
    } else {
      return false;
    }
  }
  return true;
}

export type FpcInstanceOptions = {
  MIN_SEPARATION?: number;
  NUMBER_OF_MOVEMENTS?: number;
  EXPIRATION_TIME_MIN?: number;
  MIN_MOVEMENT_STRAIGHNESS?: number;
  privateKey?: string;
  publicKey?: string;
};

export class FpcInstance {
  model: object|null=null;
  MIN_SEPARATION: number;
  NUMBER_OF_MOVEMENTS: number;
  EXPIRATION_TIME_MIN: number;
  MIN_MOVEMENT_STRAIGHNESS: number;
  privateKey: string = "";
  publicKey: string = "";
  constructor(model: object, options: FpcInstanceOptions) {
    if (model != null) {
      this.model = model;
    }
    else {
      let stable = getReleaseAssetPath({
        owner: "an3moni",
        repo: "fake_plastic_cursor",
        assetName: "mouse_classifier.json",
        prerelease: false
      })
      let pre = getReleaseAssetPath({
        owner: "an3moni",
        repo: "fake_plastic_cursor",
        assetName: "mouse_classifier.json",
        prerelease: true
      })
      if (existsSync(stable)) {
        this.model = JSON.parse(readFileSync(stable, "utf-8"))
      }
      else if (existsSync(pre)) {
        this.model = JSON.parse(readFileSync(pre, "utf-8"))
      }
      else {
        throw "Model not downloaded, use `bunx/npx fpc_js` or `bunx/npx fpc_js --pre`"
      }
    }
    this.MIN_SEPARATION = options.MIN_SEPARATION || 20;
    this.NUMBER_OF_MOVEMENTS = options.NUMBER_OF_MOVEMENTS || 5;
    this.EXPIRATION_TIME_MIN = options.EXPIRATION_TIME_MIN || 1;
    this.MIN_MOVEMENT_STRAIGHNESS = options.MIN_MOVEMENT_STRAIGHNESS || 0.8;

    if (!options.privateKey || !options.publicKey) {
      let keyPair = generateKeyPairSync("ed25519", {
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
        publicKeyEncoding: { type: "spki", format: "pem" },
      });
      this.privateKey = keyPair.privateKey;
      this.publicKey = keyPair.publicKey;
    } else {
      this.privateKey = options.privateKey;
      this.publicKey = options.publicKey;
    }
  }
  checkCaptchaVerified(recovered_sign: Uint8Array, recovered_message: string) {
    if (
      Date.now() - parseFloat(recovered_message.split(",")[1]) <
        60 * 1000 * this.EXPIRATION_TIME_MIN &&
      verify(null, recovered_message, this.publicKey, recovered_sign)
    ) {
      return true;
    } else {
      return false;
    }
  }

  prepareWidget(fingerprint: string): {
    positions: [number, number][];
    cookies: { fpc_pos: string; fpc_pos_sign: string };
  } {
    let positions: [number, number][] = [];
    positions.push([Math.random() * 100, Math.random() * 100]);
    let nx, ny;
    while (positions.length < this.NUMBER_OF_MOVEMENTS) {
      nx = Math.random() * 100;
      ny = Math.random() * 100;
      if (
        Math.sqrt(
          (positions[positions.length - 1][0] - nx) ** 2 +
            (positions[positions.length - 1][1] - ny) ** 2,
        ) >= this.MIN_SEPARATION
      ) {
        positions.push([nx, ny]);
      }
    }
    let positions_message = JSON.stringify(positions) + ";" + fingerprint;
    let signature = sign(null, positions_message, this.privateKey);
    return {
      positions: positions,
      cookies: { fpc_pos: positions_message, fpc_pos_sign: signature.toBase64() },
    };
  }

  widgetVerify(
    recovered_message: string,
    recovered_sign: Uint8Array,
    mov: [number, number][][],
    positions: [number, number][],
    size: [number, number],
    fingerprint: string,
  ): {human_score: number, cookies: {fpc_message: string, fpc_sign: string}} {
    try  {
      if ((recovered_message).split(";")[1] != fingerprint || !(verify(null, recovered_message, this.publicKey, recovered_sign))) {
        throw "The positions were signed with another ip attached to them";
      }
    }
    catch (e) {
      throw "Error, positions not signed by this server: " + e;
    }
    if (!movement_matches_buttons(mov, positions, size)) {
      throw "These movements do not match the positions given by the server";
    }

    // detect if movements are not straight enough
    for (let m in mov) {
      let features = detect.trajectoryFeatures(mov[m]);
      if (features[4] < this.MIN_MOVEMENT_STRAIGHNESS) {
        throw "Some movements were overcomplicated, please try to make straighter lines.";
      }
    }

    let human_score = 0;

    try {
      for (let m in mov) {
        let detection = detect.predictMovement(mov[m], this.model);
        human_score += detection[0] - detection[1];
      }
    } catch (e) {
      throw "Malformatted request: " + e;
    }

    if (human_score > 0) {
      let message = (fingerprint + "," + Date.now().toString())
      //console.log(message, extract_fingerprint(req))
      let signature = sign(null, message, this.privateKey)
      return {human_score: human_score, cookies: {fpc_message: message, fpc_sign: signature.toBase64()}}
    }
    return {human_score, cookies:{fpc_message:"",fpc_sign:""}}
  }
}

export default { FpcInstance };
