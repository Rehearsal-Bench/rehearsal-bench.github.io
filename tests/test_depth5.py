from unittest import TestCase
from metrics.verifier import driver
from xiangqi_depth5 import MODEL, MAX_SETTINGS


class FivePlyTest(TestCase):
    def test_opening(self):
        self.assertEqual(MODEL,'deepseek-v4.1-flash-1214')
        self.assertEqual(MAX_SETTINGS,{'thinking':{'type':'enabled'},'reasoning_effort':'max'})
        with driver() as send:
            with self.assertRaises(ValueError):
                send(task='xiangqi',opening=0,blackDepth=4)
            send(task='xiangqi',opening=0)
            baseline=send(action='h2e2')['receipt']
            self.assertEqual(baseline['reply'],'h7i7')
            self.assertNotIn('blackNodes',baseline)
            send(task='xiangqi',opening=0,blackDepth=5)
            result=send(action='h2e2')
            self.assertEqual(result['receipt']['reply'],'b7c7')
            self.assertEqual(result['receipt']['blackNodes'],274633)
            self.assertEqual(result['receipt']['blackDepth'],5)
            self.assertEqual(result['view']['history'],[{'action':'h2e2','reply':'b7c7'}])

    def test_astra_only(self):
        from unittest.mock import patch
        from pathlib import Path
        from tempfile import TemporaryDirectory
        import xiangqi_depth5 as run
        with TemporaryDirectory() as d, patch.dict(run.RUNS, {
                run.ASTRA:(Path(d), {}, 'summary-astra-depth5.json', 21)
        }), patch('sys.argv',['run','--model',run.ASTRA]), patch.object(run,'trial') as trial, \
                patch.dict('os.environ', {'RB_API_KEY':'test'}):
            run.main()
            calls = trial.call_args_list
            self.assertTrue(calls[0].kwargs['first_only'])
            self.assertEqual(sorted(c.args[3] for c in calls[1:]), [0,1,2])
            for c in calls:
                self.assertEqual(c.args[1:3], ('gpt-6.3-astra','xiangqi'))
                self.assertEqual(c.args[6], {})
                self.assertEqual(c.kwargs['black_depth'], 5)

    def test_only_verified_five_ply_games_exported(self):
        from report import chess_traces, ROOT
        from xiangqi_depth5 import RUNS
        games = chess_traces(ROOT/'results')
        self.assertEqual([t['trialId'] for t in games if t['model']==MODEL and t['group']==1], [18,19,20])
        self.assertTrue(all(t['blackDepth']==5 and t['model'] in RUNS for t in games))
        self.assertEqual(len({g['trialId'] for g in games}),len(games))

    def test_high_model_and_isolation(self):
        import xiangqi_depth5 as run
        from unittest.mock import patch
        from pathlib import Path
        from tempfile import TemporaryDirectory
        out, settings, filename, base = run.RUNS[run.HIGH]
        self.assertNotEqual(out, run.ASTRA_OUT)
        self.assertEqual(settings, {'reasoning_effort':'high'})
        self.assertTrue(set(range(base,base+3)).isdisjoint({18,19,20,21,22,23}))
        with TemporaryDirectory() as d, patch.dict(run.RUNS, {
                run.HIGH:(Path(d), settings, filename, base)
        }), patch('sys.argv',['run','--model',run.ASTRA,'--effort','high']), patch.object(run,'trial') as trial, \
                patch.dict('os.environ', {'RB_API_KEY':'test'}):
            run.main()
            calls = trial.call_args_list
            self.assertTrue(calls[0].kwargs['first_only'])
            self.assertEqual(sorted(c.args[3] for c in calls[1:]), [0,1,2])
            for c in calls:
                self.assertEqual(c.args[1:3], ('gpt-6.3-astra','xiangqi'))
                self.assertEqual(c.args[6], settings)
                self.assertEqual(c.kwargs['black_depth'], 5)

    def test_public_leaderboard(self):
        from report import chess_traces, ROOT
        from xiangqi_depth5 import ASTRA, HIGH
        games = chess_traces(ROOT/'results')
        groups = {g['group'] for g in games}
        self.assertIn(1, groups)
        self.assertEqual(len(games), 6*len(groups))
        for group_no in groups:
            for run in (HIGH,MODEL):
                selected=[g for g in games if g['run']==run and g['group']==group_no]
                self.assertEqual([g['opening'] for g in selected],[0,1,2])
                self.assertTrue(all(len(g['history'])-len(g['forcedRounds'])<=g['observed']<=g['responses'] for g in selected))
        for run, model, mode, first in [(HIGH,ASTRA,'high',24),(MODEL,MODEL,'flash-max',18)]:
            group = [g for g in games if g['run']==run and g['group']==1]
            self.assertEqual([g['trialId'] for g in group],list(range(first,first+3)))
            self.assertEqual([g['opening'] for g in group],[0,1,2])
            self.assertTrue(all(g['mode']==mode and g['model']==model for g in group))
            for g in group:
                self.assertEqual(g['observed'],g['responses'])


    def test_group_ids_and_shared_limit(self):
        from xiangqi_depth5 import group_id, GROUPS, RANKED
        from evaluate import SharedBudget, reserve
        from concurrent.futures import ThreadPoolExecutor
        from pathlib import Path
        from tempfile import TemporaryDirectory
        ids = {group_id(r,g,i) for r in RANKED for g in GROUPS for i in range(3)}
        self.assertEqual(len(ids),30)
        self.assertTrue(ids.isdisjoint({21,22,23}))
        with TemporaryDirectory() as temp:
            paths = tuple(Path(temp)/str(i) for i in range(8))
            paths[0].write_text('3')
            cap = SharedBudget(paths, 24)
            def attempt(i):
                try:
                    reserve(paths[i%len(paths)],cap)
                    return 1
                except RuntimeError:
                    return 0
            with ThreadPoolExecutor(max_workers=8) as pool:
                self.assertEqual(sum(pool.map(attempt,range(80))),21)
            self.assertEqual(sum(int(p.read_text()) for p in paths if p.exists()),24)
            with self.assertRaises(ValueError):
                reserve(Path(temp)/'other',cap)
