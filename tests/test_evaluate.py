import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from evaluate import choose, MAX_SETTINGS, MODELS, URL, trial


class InferenceTests(unittest.TestCase):
    def response(self, message, usage=None, finish='stop'):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        ledger = Path(tmp.name)/'requests.count'
        transport = patch('evaluate.urllib.request.build_opener').start()
        self.addCleanup(patch.stopall)
        transport.return_value.open.return_value = io.BytesIO(json.dumps({
            'model':MODELS[0], 'choices':[{'message':message, 'finish_reason':finish}],
            'usage':usage or {}
        }).encode())
        calls=[]
        choice=choose(MODELS[0], 'rules', {'legal_actions':['2220']}, 'test',
                      calls, ledger, 1, MAX_SETTINGS)
        req=transport.return_value.open.call_args.args[0]
        self.assertEqual(req.full_url,URL)
        payload=json.loads(req.data)
        self.assertEqual(payload['thinking'],{'type':'enabled'})
        self.assertEqual(payload['reasoning_effort'],'max')
        for field in ['max_tokens','max_completion_tokens','max_output_tokens','temperature']:
            self.assertNotIn(field,payload)
        self.assertEqual(choice,'2220')
        self.assertEqual(ledger.read_text(),'1')
        self.assertTrue(calls[0]['thinkingObserved'])
        return calls[0]

    def test_max(self):
        stats=self.response({'content':'{"action":"2220"}','reasoning_content':'NOT_FOR_LOGGING'})
        self.assertNotIn('NOT_FOR_LOGGING',json.dumps(stats))

    def test_usage_only(self):
        stats=self.response({'content':'{"action":"2220"}'},
                            {'completion_tokens_details':{'reasoning_tokens':111}})
        self.assertEqual(stats['reasoningTokens'],111)

    def test_missing_reasoning(self):
        with self.assertRaisesRegex(RuntimeError,'evidence'):
            self.response({'content':'{"action":"2220"}'})

    def test_length(self):
        with self.assertRaisesRegex(RuntimeError,'Request limit'):
            self.response({'content':'', 'reasoning_content':'...'},finish='length')

    def test_separate_checkpoints(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/f'{MODELS[0]}--xiangqi-1.json').write_text(json.dumps(
                dict(model=MODELS[0],settings={},task='xiangqi',opening=0,seed=20261216)))
            with self.assertRaisesRegex(ValueError,'incompatible'):
                trial(root,MODELS[0],'xiangqi',0,'test',1,MAX_SETTINGS)

    def test_truncated_step_retried_without_prompt_change(self):
        failed={'message':{'content':'','reasoning_content':'...'},'finish_reason':'length'}
        success={'message':{'content':'{"action":"2220"}','reasoning_content':'...'},'finish_reason':'stop'}
        with tempfile.TemporaryDirectory() as tmp, patch('evaluate.urllib.request.build_opener') as mock:
            ledger=Path(tmp)/'requests.count'
            mock.return_value.open.side_effect=[
                io.BytesIO(json.dumps({'choices':[choice]}).encode()) for choice in (failed,success)]
            stats=[]
            self.assertEqual(choose(MODELS[0],'rules',{'legal_actions':['2220']},'test',
                                    stats,ledger,2,MAX_SETTINGS),'2220')
            requests=mock.return_value.open.call_args_list
            self.assertEqual(requests[0].args[0].data,requests[1].args[0].data)
            self.assertEqual([s['finish'] for s in stats],['length','stop'])
            self.assertEqual(ledger.read_text(),'2')

    def test_high_request_evidence(self):
        from xiangqi_depth5 import ASTRA, HIGH_SETTINGS
        for observed in [True,False]:
            with self.subTest(observed=observed), tempfile.TemporaryDirectory() as tmp, patch('evaluate.urllib.request.build_opener') as mock:
                msg={'content':'{"action":"h2e2"}'}
                if observed:
                    msg['reasoning_content']='NOT_FOR_LOGGING'
                mock.return_value.open.return_value=io.BytesIO(json.dumps({
                    'model':ASTRA,'choices':[{'message':msg,'finish_reason':'stop'}],
                    'usage':{'completion_tokens_details':{'reasoning_tokens':0}}
                }).encode())
                calls=[]
                args=(ASTRA,'rules',{'legal_actions':['h2e2']},'test',calls,Path(tmp)/'count',1,HIGH_SETTINGS)
                if observed:
                    self.assertEqual(choose(*args),'h2e2')
                else:
                    with self.assertRaisesRegex(RuntimeError,'evidence'):
                        choose(*args)
                payload=json.loads(mock.return_value.open.call_args.args[0].data)
                self.assertEqual(payload['model'],'gpt-6.3-astra')
                self.assertEqual(payload['reasoning_effort'],'high')
                self.assertEqual(set(payload),{'model','messages','reasoning_effort'})
                self.assertEqual(calls[0]['thinkingObserved'],observed)
                self.assertEqual(calls[0]['reasoningTokens'],0)
                self.assertNotIn('NOT_FOR_LOGGING',json.dumps(calls))

    def test_unconfirmed_move_rejected_and_retried(self):
        from xiangqi_depth5 import ASTRA, HIGH_SETTINGS
        with tempfile.TemporaryDirectory() as tmp, patch('evaluate.urllib.request.build_opener') as mock:
            ledger=Path(tmp)/'requests.count'
            def response(action,signal):
                msg=dict(content=json.dumps({'action':action}),reasoning_content=signal)
                return io.BytesIO(json.dumps({'model':ASTRA,'choices':[{'message':msg,'finish_reason':'stop'}]}).encode())
            mock.return_value.open.side_effect=[response('b0c2',''),response('h2e2','present')]
            calls=[]
            result=choose(ASTRA,'rules',{'legal_actions':['h2e2','b0c2']},'test',calls,ledger,2,HIGH_SETTINGS,long_game=True)
            self.assertEqual(result,'h2e2')
            self.assertEqual(ledger.read_text(),'2')
            self.assertEqual(calls[0]['rejected'],'missing_reasoning')
            self.assertTrue(calls[-1]['thinkingObserved'])
            a,b=mock.return_value.open.call_args_list
            self.assertEqual(a.args[0].data,b.args[0].data)

    def test_forced_still_requires_an_api_decision(self):
        from xiangqi_depth5 import ASTRA, HIGH_SETTINGS
        with tempfile.TemporaryDirectory() as tmp, patch('evaluate.urllib.request.build_opener') as mock:
            ledger=Path(tmp)/'requests.count'
            def response(action):
                msg={'content':json.dumps({'action':action})}
                return io.BytesIO(json.dumps({'model':ASTRA,'choices':[{'message':msg,'finish_reason':'stop'}]}).encode())
            mock.return_value.open.side_effect=[response('b0c2'),response('h2e2')]
            calls=[]
            result=choose(ASTRA,'rules',{'legal_actions':['h2e2']},'test',calls,ledger,2,HIGH_SETTINGS,long_game=True)
            self.assertEqual(result,'h2e2')
            self.assertEqual(ledger.read_text(),'2')
            self.assertEqual(calls[-1]['forcedAction'],'h2e2')
            self.assertFalse(calls[-1]['thinkingObserved'])
