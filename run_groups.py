"""Resume official repeats only. The original six games are read-only."""
from concurrent.futures import ThreadPoolExecutor, as_completed
import fcntl
import getpass
import json
import os

from evaluate import SharedBudget, trial
from xiangqi_depth5 import ROOT, RUNS, RANKED, HIGH, MODEL, GROUPS, group_folder, model_for

EXTRA = tuple(GROUPS)[1:]
MAX_REQUESTS = 1500
LOCK = ROOT/'runs'/'groups.lock'


def directory(run, group):
    return group_folder(group)/RUNS[run][0].name


def remaining(run):
    for group in EXTRA:
        out = directory(run, group)
        out.mkdir(exist_ok=True, parents=True)
        for i in range(3):
            path = out/f'{model_for(run)}--xiangqi-{i+1}.json'
            if not path.exists() or not json.loads(path.read_text()).get('score'):
                yield group, i


def main():
    LOCK.parent.mkdir(exist_ok=True)
    guard = LOCK.open('a')
    fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    pending = {r:list(remaining(r)) for r in RANKED}
    ledgers = tuple(directory(r,g)/'requests.count' for r in RANKED for g in EXTRA)
    budget = SharedBudget(ledgers, MAX_REQUESTS)
    keys = {}
    for run, name in [(HIGH,'ASTRA'),(MODEL,'DEEPSEEK')]:
        if pending[run]:
            keys[run] = os.environ.pop('RB_'+name+'_KEY','') or getpass.getpass(name+' API key: ')
            if not keys[run].strip():
                raise SystemExit('Missing credential')
    if not keys:
        print('All 24 repeats finished.')
        return
    errors=[]
    def play_model(run):
        def play(item, first=False):
            group,i=item
            print('Start',run,group,i+1,flush=True)
            try:
                trial(directory(run,group),model_for(run),'xiangqi',i,keys[run],
                      budget,RUNS[run][1],first_only=first,black_depth=5)
                return True
            except Exception as exc:
                errors.append((run,group,i+1))
                print('Paused',run,group,i+1,type(exc).__name__,
                      str(exc) if type(exc) is RuntimeError else '',flush=True)
                return False
        jobs=pending[run]
        # The first paid decision is retained and verifies each key before fan-out.
        if not play(jobs[0], True):
            return
        with ThreadPoolExecutor(max_workers=12 if run==MODEL else 6) as pool:
            for job in as_completed([pool.submit(play,item) for item in jobs]):
                job.result()
    with ThreadPoolExecutor(max_workers=len(keys)) as pool:
        list(pool.map(play_model,keys))
    print('Requests reserved:',sum(int(p.read_text()) for p in ledgers if p.exists()),flush=True)
    if errors:
        raise SystemExit('Paused games: '+str(errors))


if __name__=='__main__':
    main()
