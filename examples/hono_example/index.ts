import { Hono } from 'hono'
import { serveStatic, getConnInfo } from '@hono/bun';
import type { Context } from 'hono';
import path from 'path';
import widget_template from "./widget.html" with { type: "text" }
import model from './model.json' with {type: "json"}
import { FpcHono } from 'fpc_hono';

function extract_fingerprint(c: Context) {
  return getConnInfo(c).remote.address
}

const app = new Hono()
let captcha = new FpcHono(model, extract_fingerprint, {COOKIES_ARE_PRIVATE: false})

app.use('/static/fpc.js', serveStatic({ path: './static/fpc.js' }))
app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.get('/widget', (c: Context) => {
  try {
    return captcha.prepareWidget(c, widget_template.toString())
  }
  catch (e) {
    return c.text("Error: " + e)
  }
})

app.get('/only-humans', (c: Context) => {
  let computed: boolean;
  try {
    computed = captcha.checkCaptchaVerified(c)
    if (computed) {
      return c.text("hello fellow human")
    }
    else {
      return c.text("not authorized")
    }
  }
  catch (e) {
    return c.text("Error: " + e);
  }
})

app.post('/widget-verify', (c) => {
  try {
    return captcha.widgetVerify(c)
  }
  catch (e) {
    return c.text("Error: " + e)
  }
})

export default app
