import express from 'express';
//import model from './model.json' with {type: "json"}
import { installFpc } from "fpc_express";
var cookieParser = require('cookie-parser')

const app = express()
const port = 3000

const fpc = installFpc();

app.use(express.json());
app.use(cookieParser())
app.use(fpc.router)

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.get('/only-humans', fpc.requireVerified, (req, res) =>{
  res.send("Hello humans")
})

app.listen(port, () => {
  console.log(`Example app listening on http://localhost:${port}`)
})
