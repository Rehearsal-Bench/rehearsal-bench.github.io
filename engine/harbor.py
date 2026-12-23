"""The checked-in task directories are authoritative; export only copies them."""
from shutil import copytree, ignore_patterns
from metrics.verifier import ROOT, TASKS


def export(directory):
    directory.mkdir(parents=True, exist_ok=True)
    if any(directory.iterdir()):
        raise FileExistsError("choose an empty output directory")
    for name in TASKS:
        copytree(ROOT/"tasks"/name, directory/name, ignore=ignore_patterns('.DS_Store','__pycache__'))
