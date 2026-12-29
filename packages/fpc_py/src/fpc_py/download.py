import argparse
import hashlib
import json
import os
import tempfile
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from platformdirs import user_cache_path

OWNER = "an3moni"
REPO = "fake_plastic_cursor"
ASSET_NAME = "mouse_classifier.joblib"  # Exact filename attached to each GitHub release
API_URL = f"https://api.github.com/repos/{OWNER}/{REPO}/releases"


def model_path() -> Path:
    """Return the path where this library's model asset is cached."""
    return user_cache_path("fpc_py") / ASSET_NAME


def _get_json(url: str):
    request = Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "fpc_py",
        },
    )
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def _find_asset(include_prereleases: bool) -> dict:
    # The API is paginated. Follow pages until a matching release is found
    # or GitHub indicates there are no more.
    url = f"{API_URL}?per_page=100"

    while url:
        releases = _get_json(url)

        for release in releases:
            if release["draft"]:
                continue
            if release["prerelease"] and not include_prereleases:
                continue

            for asset in release["assets"]:
                if asset["name"] == ASSET_NAME:
                    return asset

        # GitHub provides pagination links in the response headers. For
        # simplicity, this example stops after the first 100 releases.
        # If your repo might exceed 100 releases, use an HTTP client that
        # exposes the Link header and follow its "next" URL.

        break

    kind = (
        "release (including prereleases)" if include_prereleases else "stable release"
    )
    raise RuntimeError(f"No {kind} contains asset {ASSET_NAME!r}")


def download_model(include_prereleases: bool = False) -> Path:
    asset = _find_asset(include_prereleases)
    destination = model_path()
    destination.parent.mkdir(parents=True, exist_ok=True)

    digest = hashlib.sha256()
    temp_path = None

    try:
        request = Request(
            asset["browser_download_url"],
            headers={"User-Agent": "fpc_py"},
        )
        with urlopen(request, timeout=60) as response:
            with tempfile.NamedTemporaryFile(
                dir=destination.parent, delete=False
            ) as temp_file:
                temp_path = Path(temp_file.name)
                while chunk := response.read(1024 * 1024):
                    temp_file.write(chunk)
                    digest.update(chunk)

        # GitHub release assets may include a SHA-256 digest.
        expected = asset.get("digest")
        if expected and expected.startswith("sha256:"):
            if digest.hexdigest() != expected.removeprefix("sha256:"):
                raise RuntimeError("Downloaded asset failed SHA-256 verification")

        os.replace(temp_path, destination)
        return destination

    except (HTTPError, URLError, TimeoutError) as exc:
        raise RuntimeError(f"Download failed: {exc}") from exc
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Download the model asset from a GitHub release."
    )
    parser.add_argument(
        "--pre",
        action="store_true",
        help="Allow prereleases when selecting the release.",
    )
    args = parser.parse_args()

    path = download_model(include_prereleases=args.pre)
    print(f"Model saved to {path}")


if __name__ == "__main__":
    main()
