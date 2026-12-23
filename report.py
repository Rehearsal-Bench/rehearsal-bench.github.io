"""Offline audit and paired report; no credentials, network or live API access."""
import json
from hashlib import sha256
import os
from pathlib import Path
from statistics import mean
import subprocess
import tempfile
from evaluate import SEEDS
from metrics.verifier import replay, ROOT
from tests.check_chess import check
from xiangqi_depth5 import RUNS, HIGH, MODEL, model_for, group_folder, group_id, GROUPS, RANKED


def verify_task(name, records, *, black_depth=3):
    task = ROOT/'tasks'/name
    with tempfile.TemporaryDirectory() as temp:
        actions=[[row['action'] for row in r['history']] for r in records]
        (Path(temp)/'actions.json').write_text(json.dumps(actions))
        env=dict(os.environ,RB_APP=str(task/'environment'),RB_ARTIFACTS=temp,RB_VERIFIER=temp,
                 RB_BLACK_DEPTH=str(black_depth))
        subprocess.run([task/'tests/test.sh'],cwd=task,env=env,check=True)
        score=json.loads((Path(temp)/'reward.json').read_text())
        metric,field='mean_points','points'
        if score.get('valid')!=1 or score[metric]!=mean(r['score'][field] for r in records):
            raise ValueError('verifier mismatch')
        return score


def chess_traces(folder):
    trials = []
    for group in GROUPS:
        source = group_folder(group, folder)
        if not all((source/RUNS[r][2]).exists() for r in RANKED):
            if group == 1:
                raise ValueError('Missing original results')
            continue
        for run in RANKED:
            trials.extend(read_set(source, group, run))
    return trials


def forced_rounds(rec):
    if not rec['requests'] or len(rec['history'])!=len(rec['requests']):
        raise ValueError('missing requests')
    forced=[]
    for i,(step,calls) in enumerate(zip(rec['history'],rec['requests']),1):
        if not calls or calls[-1].get('rejected'):
            raise ValueError('invalid final response')
        if any(not c['thinkingObserved'] and c.get('rejected')!='missing_reasoning' for c in calls[:-1]):
            raise ValueError('unaccounted response')
        final=calls[-1]
        if not final['thinkingObserved']:
            if (final.get('forcedAction')!=step['action'] or final['finish']!='stop'
                    or final['model']!=rec['model']):
                raise ValueError('missing reasoning evidence')
            forced.append(i)
    return forced


def read_set(folder, group, run):
    # Only complete, audited five-ply sets get a place on the site.
    trials = []
    out, settings, filename, _ = RUNS[run]
    model = model_for(run)
    mode, suffix = {MODEL:('flash-max','Max'), HIGH:('high','High')}[run]
    summary = json.loads((folder/filename).read_text())
    if (summary['model'], summary['blackDepth'], summary['settings'], summary['chess']['valid']) != (model, 5, settings, 1):
        raise ValueError('inconsistent five-ply summary')
    if group>1 and summary['group']!=group:
        raise ValueError('incorrect group')
    for i in range(3):
        raw = (folder/out.name/f'{model}--xiangqi-{i+1}.json').read_bytes()
        if group>1 and sha256(raw).hexdigest()!=summary['files'][i]:
            raise ValueError('game modified since verification')
        rec = json.loads(raw)
        if (rec['model'], rec['task'], rec['settings'], rec['opening'], rec['seed'], rec['blackDepth'], rec['score']) != (
                model, 'xiangqi', settings, i, SEEDS[i], 5, summary['scores'][i]):
            raise ValueError('inconsistent five-ply results')
        calls = [a for step in rec['requests'] for a in step]
        observed = sum(a['thinkingObserved'] for a in calls)
        forced = forced_rounds(rec)
        if forced:
            check(rec)
        trials.append({**{k:rec[k] for k in ('model','task','opening','seed','history','score','blackDepth')},
                       'mode':mode, 'trialId':group_id(run,group,i), 'group':group, 'run':run,
                       'observed':observed, 'responses':len(calls), 'forcedRounds':forced,
                       'label':model + ' · ' + suffix})
    return trials


def write_traces(folder):
    trials = chess_traces(folder)
    if len({t['trialId'] for t in trials}) != len(trials):
        raise ValueError('Duplicate trial ID')
    for trial in trials:
        # Static playback only needs the moves and the adjudicated outcome.
        trial['history'] = [dict(action=s['action'],reply=s['reply']) for s in trial['history']]
    raw = json.dumps(trials, ensure_ascii=False, separators=(',',':'))
    (ROOT/'site/trials.js').write_text('window.trials = '+raw+';\n')


if __name__=='__main__':
    write_traces(ROOT/'results')
