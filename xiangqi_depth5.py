"""Play one selected model against the five-ply opponent on the three public openings."""
import argparse
import getpass
import json
import os
from concurrent.futures import ThreadPoolExecutor, as_completed

from evaluate import MAX_SETTINGS, trial
from metrics.verifier import ROOT

MODEL = 'deepseek-v4.1-flash-1214'
OUT = ROOT/'results'/'xiangqi-1214-max-depth5'
ASTRA = 'gpt-6.3-astra'
ASTRA_OUT = ROOT/'results'/'xiangqi-astra-depth5'
HIGH = ASTRA + '-high'
HIGH_SETTINGS = {'reasoning_effort': 'high'}
# Snapshot directory, API options, summary filename, stable public trial IDs.
RUNS = {
    MODEL: (OUT, MAX_SETTINGS, 'summary-depth5.json', 18),
    ASTRA: (ASTRA_OUT, {}, 'summary-astra-depth5.json', 21),
    HIGH: (ROOT/'results'/'xiangqi-astra-high-depth5', HIGH_SETTINGS, 'summary-astra-high-depth5.json', 24),
}
LIMIT = 240
GROUPS = range(1, 6)
RANKED = (HIGH, MODEL)


def group_folder(group, root=ROOT/'results'):
    if group not in GROUPS:
        raise ValueError('unknown group')
    return root if group == 1 else root/f'group-{group:02d}'


def group_id(run, group, i):
    # Keep old URLs intact, including 21–23 previously assigned to Astra default.
    return RUNS[run][3]+i if group==1 else 27+6*(group-2)+3*RANKED.index(run)+i


def model_for(run):
    return ASTRA if run == HIGH else run


def select_run(*,with_group=False):
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', choices=(MODEL, ASTRA), default=MODEL)
    parser.add_argument('--effort', choices=['high'])
    if with_group:
        parser.add_argument('--group', choices=GROUPS, type=int, default=1)
    args = parser.parse_args()
    if args.effort and args.model != ASTRA:
        parser.error('--effort high is for Astra only')
    run = HIGH if args.effort else args.model
    if with_group:
        if args.group>1 and run not in RANKED:
            parser.error('additional groups use Astra High or DeepSeek Max')
        return run,args.group
    return run


def main():
    run = select_run()
    model = model_for(run)
    out, settings, _, _ = RUNS[run]
    out.mkdir(parents=True, exist_ok=True)
    remaining = []
    for i in range(3):
        path = out/f'{model}--xiangqi-{i+1}.json'
        if not path.exists() or not json.loads(path.read_text()).get('score'):
            remaining.append(i)
    if not remaining:
        print('All three games already finished.')
        return
    key = os.environ.pop('RB_API_KEY', '') or getpass.getpass('API token: ')
    if model == ASTRA and 0 in remaining:
        # The first real move is also the API compatibility check.
        trial(out, model, 'xiangqi', 0, key, LIMIT, settings, first_only=True, black_depth=5)
    errors = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = {pool.submit(trial, out, model, 'xiangqi', i, key, LIMIT,
                            settings, black_depth=5): i for i in remaining}
        for job in as_completed(jobs):
            if job.exception():
                err = job.exception()
                errors.append(jobs[job])
                print('Paused opening', jobs[job], type(err).__name__,
                      str(err) if type(err) is RuntimeError else '', flush=True)
    if errors:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
