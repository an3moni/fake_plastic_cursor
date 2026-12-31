# Training the model

The model is trained from the `/dataset` directory in the main repo, and tested with the `/test_dataset`.

## Commands

These commands, when executed at the root of the project, are used to interact with the model:

- `uv run train`: trains the model (mouse_classifier.joblib)
- `uv run test --md test_results.md`: tests the model and outputs results in markdown format
- `uv run export-model`: transforms the default .joblib model into a .json that can be used by more languages than python
- `uv run serve-dev`: starts a server on `localhost:8000` which can be used to test the model or generate data for its training

## Model releases

There are recurrent model releases (mosly prereleases). To update the version of the model you are running, see [the model setup](quickstart.md#download-and-setup-the-model) on quickstart.

These relases will have two files:

- `mouse_classifier.json`, for all libraries
- `mouse_classifier.joblib`, exclusively for the python libraries (maybe they will use the `.json` in the future)
