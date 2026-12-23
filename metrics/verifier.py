"""A fresh driver process reconstructs each game from its action stream."""
import json
from contextlib import contextmanager
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
TASKS = ("xiangqi",)


@contextmanager
def driver():
    with subprocess.Popen(["node", ROOT/"engine/driver.cjs"], text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        def send(**message):
            proc.stdin.write(json.dumps(message)+"\n")
            proc.stdin.flush()
            reply = json.loads(proc.stdout.readline())
            if "error" in reply:
                raise ValueError(reply["error"])
            return reply
        try:
            yield send
        finally:
            proc.stdin.close()


def replay(record):
    task = record["task"]
    if task not in TASKS:
        raise ValueError("unknown task")
    with driver() as send:
        output = send(task=task, seed=record.get("seed", 20261216), opening=record.get("opening", 1),
                      blackDepth=record.get("blackDepth", 3))
        for index, row in enumerate(record["history"], 1):
            output = send(action=row["action"])
            trusted = output["receipt"]
            if any(row.get(k) != value for k,value in trusted.items()):
                raise ValueError(f"receipt mismatch at step {index}")
        if "score" in record and output["score"] != record["score"]:
            raise ValueError("score mismatch")
        return output["score"]
