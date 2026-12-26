from pathlib import Path
import subprocess

script_directory = Path(__file__).resolve().parent
project_path = str(script_directory) + "/../../"


def run_child_flask() -> None:
    subprocess.run(
        [
            "uv",
            "run",
            "--project",
            project_path,
            "flask",
            "--app",
            project_path + "app.py",
            "run",
        ],
        cwd=project_path,
        check=True,
    )
