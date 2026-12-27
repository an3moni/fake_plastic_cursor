# Fake plastic cursor

[![Latest version](https://img.shields.io/badge/dynamic/toml?url=https%3A%2F%2Fgithub.com%2Fan3moni%2Ffake_plastic_cursor%2Fraw%2Frefs%2Fheads%2Fmain%2Fpyproject.toml&query=project.version&style=for-the-badge&logo=python&label=version)](pyproject.toml#L3)

A small neural network to differentiate human cursor movement from artificial (AI/bot) cursor movement, along with some helper scripts, examples and it's training dataset.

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

## FAQ

### What can I do with this?

This project is LICENSED under the [MIT](https://opensource.org/license/MIT) open source license (as seen in [LICENSE](LICENSE)), which means (simplified, please read the license if necessary):

- You can do almost anything with the code
- You do not need to contribute changes you do to the codebase (not copyleft)
- No patent protection (please dont sue us)
- Attribution is required (the copyright notice must to be included with the Software)
- You can even train an AI/neural network to not be detected by this system (please dont)
