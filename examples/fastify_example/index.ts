import Fastify from "fastify";
import type { FastifyRequest } from "fastify";
import { FpcFastify } from "fpc_fastify";
import path from "path";
import widget_template from "./widget.html" with { type: "text" };
import model from "./model.json" with { type: "json" };
import { fastifyCookie } from "@fastify/cookie";
import fastifyStatic from "@fastify/static";

const fastify = Fastify({
  logger: false,
});

fastify.register(fastifyStatic, {
  root: path.join(import.meta.dirname, "static"),
  prefix: "/static/",
});
fastify.register(fastifyCookie);

function fingerprint(request: FastifyRequest): string {
  return request.ip;
}

let captcha = new FpcFastify(model, fingerprint, {
  COOKIES_ARE_PRIVATE: true,
});

// Declare a route
fastify.get("/", function (request, reply) {
  reply.send({ hello: "world" });
});

fastify.get("/widget", (request, reply) => {
  try {
    captcha.prepareWidget(request, reply, widget_template.toString());
  } catch (e) {
    reply.send(e);
  }
});

fastify.post("/widget-verify", (request, reply) => {
  try {
    captcha.widgetVerify(request, reply);
  } catch (e) {
    reply.send(e);
  }
});

fastify.get("/only-humans", (request, reply) => {
  let computed: boolean;
  try {
    computed = captcha.checkCaptchaVerified(request);
    if (computed) {
      reply.send("hello fellow human");
    } else {
      reply.send("not authorized");
    }
  } catch (e) {
    reply.send(e);
  }
});
// Run the server!
fastify.listen({ port: 3000 }, function (err, address) {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
  // Server is now listening on ${address}
});
