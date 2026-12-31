# Quick start

## Install the packages

<!-- tabs:start -->

#### **flask / fastapi <i class="devicon-python-plain"></i>**

Use `uv` or `pip` to install `fpc-frameworkName`

```bash
uv add fpc-flask
# or
pip install fpc-fastapi
```

#### **express / hono / fastify <i class="devicon-javascript-plain"></i>**

Use your package manager (`npm`, `bun`, `pnpm`...) to install `fpc-frameworkName`

```bash
bun add fpc-express
# or
npm install fpc-hono
# ...
```

<!-- tabs:end -->

## Download and setup the model

<!-- tabs:start -->

#### **flask / fastapi <i class="devicon-python-plain"></i>**

There is a command to automatically download the latest model and place it in an accessible place for the library:

```bash
uv run fpc-download-model
# or, for the pre-release model
uv run fpc-download-model --pre
```

#### **express / hono / fastify <i class="devicon-javascript-plain"></i>**

There is a command to automatically download the latest model and place it in an accessible place for the library:

```bash
bunx/npx fpc_js
bunx/npx fpc_js --pre # for the pre-release model
```

If it is not working, try adding the latest version number:

```bash
bunx/npx fpc_js@a.b.c # eg. 0.1.3
```

<!-- tabs:end -->

## Usage

<!-- tabs:start -->

#### **flask <i class="devicon-python-plain"></i>**

The `fpc_flask` library is a flask plugin, so you can use it directly:

```python
from fpc_flask import FpcFlask
from flask import Flask

app = Flask(__name__)
captcha = FpcFlask(app)

@app.route("/only-humans") # this route is only available to verified clients
@captcha.required  # non-verified clients will be redirected to the verification widget
def only_humans():
    return "Hello human"

@app.route("/") # this route can be accessed by both verified and non-verified clients
def main():
    return "Hello everyone"
```

This will create two routes `/fpc_widget` and `/fpc_verify`. Please **DO NOT** obstruct them or interact with them.

#### **fastapi <i class="devicon-python-plain"></i>**

The `fpc_fastapi` library is a fastapi plugin, so you can use it directly:

```python
from fastapi import Depends, FastAPI
from fpc_fastapi import FpcFastapi

app = FastAPI()
captcha = FpcFastapi()
captcha.install(app)


@app.get("/") # this route can be accessed by everyone
def read_root():
    return {"Hello": "World"}


@app.get("/only-humans", dependencies=[Depends(captcha.depend)])
def only_humans(request): # requesting this route without verification redirects to the captcha page
    return "Hello human"
```

This will create two routes `/fpc_widget` and `/fpc_verify`. Please **DO NOT** obstruct them or interact with them.

#### **expressJS <i class="devicon-javascript-plain"></i>**

The `fpc_express` library is a expressJS plugin, so you can use it directly. It requires you to include the [cookie-parser](https://www.npmjs.com/package/cookie-parser) middleware.

```typescript
import express from "express";
import { installFpc } from "fpc_express";
var cookieParser = require("cookie-parser");

const app = express();
const fpc = installFpc();

app.use(express.json());
app.use(cookieParser());
app.use(fpc.router);

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.get("/only-humans", fpc.requireVerified, (req, res) => {
  res.send("Hello humans"); // this route is only accessible to verified clients
});

app.listen(3000, () => {
  console.log(`Example app listening on http://localhost:${port}`);
});
```

This will create two routes `/fpc_widget` and `/fpc_verify`. Please **DO NOT** obstruct them or interact with them.

#### **others**

To use other libraries, take a look at their [examples](https://github.com/an3moni/fake_plastic_cursor/tree/main/examples) at the repository.
We are working to make their developer experience similar to the flask library's.

<!-- tabs:end -->
