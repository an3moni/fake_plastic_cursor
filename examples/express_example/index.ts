import express from 'express';
import path from 'path';
import detect from './detect';
import widget_template from "./widget.html" with { type: "text"}
import model from './model.json' with {type: "json"}
import { generateKeyPairSync, sign, verify } from "node:crypto";
var cookieParser = require('cookie-parser')

function extract_fingerprint(req){
  return req.ip;
}

function movement_matches_buttons(movements: number[][][], positions: number[][], sizes: number[]) {
  // accumulate movements
  let accumulated_x: number[] = []
  let accumulated_y: number[] = []
  for (let m in movements) {
    accumulated_y.push(0)
    accumulated_x.push(0)
    for (let n in movements[m]) {
      accumulated_x[accumulated_x.length-1] += movements[m][n][1]
      accumulated_y[accumulated_y.length-1] += movements[m][n][2]
    }
    accumulated_y[accumulated_y.length-1] = accumulated_y[accumulated_y.length-1] / sizes[0] * 100
    accumulated_x[accumulated_x.length-1] = accumulated_x[accumulated_x.length-1] / sizes[0] * 100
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


const app = express()
const port = 3000

const MIN_SEPARATION = 20
const NUMBER_OF_MOVEMENTS = 5
const EXPIRATION_TIME_MIN = 1
const MIN_MOVEMENT_STRAIGHNESS = 0.8
const COOKIES_ARE_PRIVATE = false

// Generate an Ed25519 key pair and export as PEM.
const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

//app.use(express.urlencoded({ extended: true })); // for parsing application/x-www-form-urlencoded
app.use(express.json());
app.use(cookieParser())

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.post('/widget-verify', (req, res) => {
  let data = req.body

  if (!("fpc_pos_sign" in req.cookies) || !("fpc_pos" in req.cookies)) {
    res.send("Cookies missing")
    return;
  }

  if (!("movements" in data) || !("size" in data)) {
    res.send("Expected 'movements', 'positions' and 'size' keys in JSON body")
    return;
  }
  // verify positions are the given ones
  let recovered_message: string, recovered_sign;
  try {
    recovered_sign = Uint8Array.fromBase64(
      req.cookies["fpc_pos_sign"]
    )
    recovered_message = atob(
      req.cookies["fpc_pos"]
    )

    //this should be recovered_message.decode("utf-8")
    if ((recovered_message).split(";")[1] != extract_fingerprint(req) || !(verify(null, recovered_message, publicKey, recovered_sign))) {
      res.send("The positions were signed with another ip attached to them");
      return;
    }
  } catch (e) {
    console.log(e)
    res.send("Error, the positions in the body are not signed by the server: " + e);
    return;
  }

  // verify movements match positions
  //this should be recovered_message.decode("utf-8")
  let pos = JSON.parse(recovered_message.split(";")[0] || "[]")
  let mov = data["movements"]
  if (!(movement_matches_buttons(mov, pos, data["size"]))) {
    res.send("These movements do not match the positions given by the server")
    return;
  }

  // detect if movements are not straight enough
  for (let m in mov) {
    let features = detect.trajectoryFeatures(mov[m])
    if (features[4] < MIN_MOVEMENT_STRAIGHNESS) {
      res.send("Some movements were overcomplicated, please try to make straighter lines.")
      return;
    }
  }
  // detect humanity in movements
  let human_score = 0

  try {
    for (let m in mov) {
      let detection = detect.predictMovement(mov[m], model)
      human_score += detection[0] - detection[1]
    }
  }
  catch (e) {
    res.send("Malformatted request: " + e);
    return;
  }
  if (human_score > 0) {
    let message = (extract_fingerprint(req) + "," + Date.now().toString())
    //console.log(message, extract_fingerprint(req))
    let signature = sign(null, message, privateKey)
    res.cookie(
      "fpc_sign",
      signature.toBase64(),
      {
        secure: true,
        httponly: COOKIES_ARE_PRIVATE,
        samesite: "lax",
        path: "/",
      }
    )
    res.cookie(
      "fpc_message",
      btoa(message),
      {
        secure: true,
        httponly: COOKIES_ARE_PRIVATE,
        samesite: "lax",
        path: "/",
      }
    )
  }
    res.send(human_score.toString())
})

app.get('/widget' , (req , res)=>{
    let positions: number[][] = []
    positions.push([Math.random() * 100, Math.random() * 100])
    let nx, ny
    while(positions.length < NUMBER_OF_MOVEMENTS){
        nx = Math.random() * 100
        ny = Math.random() * 100
        if (
            Math.sqrt((positions[positions.length-1][0] - nx) ** 2 + (positions[positions.length-1][1] - ny) ** 2)
            >= MIN_SEPARATION
        ){
            positions.push([nx, ny])
        }
    }
  let positions_message = JSON.stringify(positions) + ";" + extract_fingerprint(req);
    res.cookie('fpc_pos', btoa(positions_message), {
        secure: true,
        httpOnly: COOKIES_ARE_PRIVATE,
        sameSite: 'lax',
        path: '/',
    });
    let signature = sign(
        null,
        positions_message,
        privateKey
    );

    res.cookie(
        "fpc_pos_sign",
        signature.toBase64(),
        {
            secure: true,
            httpOnly: COOKIES_ARE_PRIVATE,
            sameSite: "lax",
            path:"/",
        }
    )

    res.send(widget_template.replace("{{ positions }}", JSON.stringify(positions)))
})

app.get('/only-humans', (req, res) =>{
    if (!("fpc_sign" in req.cookies) || !("fpc_message" in req.cookies)){
        res.send("Cookies missing")
        return;
    }
    let recovered_message, recovered_sign
    try{
        recovered_sign = Uint8Array.fromBase64(
            req.cookies["fpc_sign"]
        )
        recovered_message = atob(
            req.cookies["fpc_message"]
        )
    }
    catch(e: Error){
        res.send("Error, the cookies were in an invalid format: " + e)
        return;
    }
  try {
    //console.log(verify(null, recovered_message, publicKey, recovered_sign))
    //console.log(recovered_message.split(",")[1], recovered_message)
    //console.log(Date.now() - parseInt(recovered_message.split(",")[1]))
        if (
            Date.now() - parseFloat(recovered_message.split(",")[1])
            < 60 * 1000 * EXPIRATION_TIME_MIN && verify(null, recovered_message, publicKey, recovered_sign)
        ){
            res.send("hello fellow human")
            return
        }
        else{
            res.send("not authorized")
            return
        }
    }
    catch(e: Error){
        res.send("Error: "+e)
        return;
    }
})

app.use("/static", express.static(path.join(__dirname, 'static')))

app.listen(port, () => {
  console.log(`Example app listening on http://localhost:${port}`)
})
