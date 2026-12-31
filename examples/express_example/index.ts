import express from 'express';
import path from 'path';
import widget_template from "./widget.html" with { type: "text" }
//import model from './model.json' with {type: "json"}
import { FpcExpress } from "fpc_express";
var cookieParser = require('cookie-parser')

function extract_fingerprint(req){
  return req.ip;
}

const app = express()
const port = 3000

let captcha = new FpcExpress(null, extract_fingerprint)

const privateKey = captcha.privateKey;
const publicKey = captcha.publicKey;

app.use(express.json());
app.use(cookieParser())

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.post('/widget-verify', (req, res) => {
  try {
    captcha.widgetVerify(req, res)
  }
  catch (e) {
    res.send(e)
  }
})

app.get('/widget', (req, res) => {
  try {
    captcha.prepareWidget(req, res, widget_template.toString())
  }
  catch (e) {
    res.send(e)
  }
})

app.get('/only-humans', (req, res) =>{
  let computed: boolean;
  try {
    computed = captcha.checkCaptchaVerified(req)
    if (computed) {
      res.send("hello fellow human")
    }
    else {
      res.send("not authorized")
    }
  }
  catch (e) {
    res.send(e)
  }
})

app.use("/static", express.static(path.join(__dirname, 'static')))

app.listen(port, () => {
  console.log(`Example app listening on http://localhost:${port}`)
})
