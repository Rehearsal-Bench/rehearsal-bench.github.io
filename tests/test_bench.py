import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from shutil import copytree

from metrics.verifier import driver, ROOT, TASKS
from engine.harbor import export


class Cases(unittest.TestCase):
    def test_legal(self):
        for task in TASKS:
            with driver() as send:
                view=send(task=task)['view']
                self.assertNotIn("regime",view['observation'])
                self.assertNotIn('seed',view)
                with self.assertRaises(ValueError):
                    send(action='impossible')

    def test_shared_worlds(self):
        subprocess.run(['node','tests/worlds.cjs'],check=True,cwd=ROOT)

    def test_native_tasks(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            export(root)
            for name in TASKS:
                with self.subTest(task=name):
                    task=root/name
                    artifacts=task/'artifacts'
                    clean=task/'environment'
                    self.assertTrue((task/'task.toml').is_file())
                    env=dict(os.environ,RB_APP=str(copytree(clean,task/'agent')),
                             RB_SOLUTION=str(task/'solution'),RB_ARTIFACTS=str(artifacts),
                             RB_VERIFIER=str(task/'verifier'))
                    subprocess.run([task/'solution/solve.sh'],env=env,check=True)
                    env['RB_APP']=str(clean)
                    def grade():
                        subprocess.run([task/'tests/test.sh'],env=env,check=True)
                        return json.loads((task/'verifier/reward.json').read_text())
                    self.assertEqual(grade()['reward'],1)
                    f=artifacts/'actions.json'
                    records=json.loads(f.read_text())
                    self.assertEqual(len(records),3)
                    if name=='xiangqi':
                        self.assertGreater(max(map(len,records)),20)
                    for invalid in [records[:2], [['illegal']]+records[1:],
                                    [records[0][:-1]]+records[1:],
                                    [records[0]+[records[0][0]]]+records[1:]]:
                        f.write_text(json.dumps(invalid))
                        self.assertEqual(grade()['valid'],0)
