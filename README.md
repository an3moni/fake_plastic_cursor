# Fake plastic cursor

[![GitHub Tag](https://img.shields.io/github/v/tag/an3moni/fake_plastic_cursor?include_prereleases&sort=date&style=for-the-badge&label=model%20pre-release)](https://github.com/an3moni/fake_plastic_cursor/releases/)

A small neural network to differentiate human cursor movement from artificial (AI/bot) cursor movement, along with some helper scripts, examples and it's training dataset.

## Implementations/examples

| platform     | used library                                  | generalization                      | path                                                            |
| ------------ | --------------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| flask (py)   | [fpc-flask](packages/fpc_flask/README.md)     | [fpc-py](packages/fpc_py/README.md) | [/examples/flask_example](examples/flask_example/README.md)     |
| fastapi (py) | [fpc-fastapi](packages/fpc_fastapi/README.md) | [fpc-py](packages/fpc_py/README.md) | [/examples/fastapi_example](examples/fastapi_example/README.md) |
| express (js) | [fpc-express](packages/fpc_express/README.md) | [fpc-js](packages/fpc_js/README.md) | [/examples/express_example](examples/express_example/README.md) |
| hono (js)    | [fpc-hono](packages/fpc_hono/README.md)       | [fpc-js](packages/fpc_js/README.md) | [/examples/hono_example](examples/hono_example/README.md)       |
| fastify (js) | [fpc-fastify](packages/fpc_fastify/README.md) | [fpc-js](packages/fpc_js/README.md) | [/examples/fastify_example](examples/fastify_example/README.md) |

> Now the python implementations can use `uv run fpc-download-model` to automatically place the model in an adequate directory or update it, no need to do it manually. The javascript versions do not have it yet.

## Usage

### `uv run serve-dev`

This starts a small server on `localhost:8000` with the pages to:

- gather data to train the model (generate_data.html)
- test out the model (model_tester.html)

### `cd examples/flask_example && uv run flask run`

This starts the server with a (very rough) example on how to use this as a widget.

### `uv run test --md test_results.md`

Tests the model with the `test_dataset`

### Other commands

- `uv run train`: train the model on the dataset in (`/dataset`)
- `uv run export-model`: transform the `.joblib` into a `.json` usable directly by the browser (used only by the dev server, not by the actual example)

## License

This project is licensed under the [MIT](https://opensource.org/license/MIT) open source license (as seen in [LICENSE](LICENSE)), which means (in simple terms, please read the license if necessary):

- You can do almost anything with the code
- You do not need to contribute changes you do to the codebase (not copyleft)
- No patent protection (please dont sue us)
- Attribution is required (the copyright notice must to be included with the Software)
- You can even train an AI/neural network to not be detected by this system (please dont)
