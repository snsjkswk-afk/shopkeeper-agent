import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)


def revision():
    return tuple(p.stat().st_mtime_ns if p.exists() else None
                 for p in (ROOT / ".env", ROOT / "conf/app_config.yaml"))


def run():
    while True:
        version = revision()
        process = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app",
                                    "--host", "127.0.0.1", "--port", "8000"])
        try:
            while version == revision():
                if process.poll() is not None:
                    return process.returncode
                time.sleep(1)
            time.sleep(0.5)
        finally:
            if process.poll() is None:
                process.terminate()
                process.wait()


if __name__ == "__main__":
    try:
        sys.exit(run())
    except KeyboardInterrupt:
        pass
