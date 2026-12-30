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

The command to automatically download the model is not available in js yet. For now, you need to go to the project's [releases page](https://github.com/an3moni/fake_plastic_cursor/releases), download the `mouse_classifier.json` and, from your js/ts:

```typescript
import model from "./mouse_classifier.json" with { type: "json" };
```

<!-- tabs:end -->
