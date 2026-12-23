"""Matched multi-episode driver with a durable per-request budget."""
import json
import socket
import http.client
import threading
import time
from dataclasses import dataclass
from pathlib import Path
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from metrics.verifier import ROOT, driver

MODELS = ['deepseek-v4.1-flash-1214', 'gpt-6.3-astra']
SEEDS = [20261216, 20261217, 20261218]
URL = 'https://kjapi.botsmart.net/v1/chat/completions'
SYSTEM = '你是决策者。比较候选行动的长期后果后，从合法列表选一项。只返回一行JSON {"action":"动作代码"}，不要解释。'
MAX_SETTINGS = {'thinking':{'type':'enabled'},'reasoning_effort':'max'}
lock = threading.Lock()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


@dataclass(frozen=True)
class SharedBudget:
    ledgers: tuple[Path, ...]
    maximum: int


def reserve(ledger,limit):
    with lock:
        n=int(ledger.read_text()) if ledger.exists() else 0
        if isinstance(limit,SharedBudget):
            if ledger not in limit.ledgers:
                raise ValueError('untracked ledger')
            used=sum(int(p.read_text()) for p in limit.ledgers if p.exists())
            exhausted=used>=limit.maximum
        else:
            exhausted=n>=limit
        if exhausted:
            raise RuntimeError('Request limit reached')
        temp=ledger.with_suffix('.tmp')
        temp.write_text(str(n+1))
        temp.replace(ledger)


def choose(model, rules, view, key, calls, ledger, limit, settings, *, long_game=False):
    prompt=rules+'\n'+json.dumps(view,ensure_ascii=False,separators=(',',':'))
    messages=[{'role':'system','content':SYSTEM},{'role':'user','content':prompt}]
    # Long games may span network interruptions. Gate retries before billing.
    retries = 8 if long_game else 5
    for invalid in range(4):
        data=json.dumps(dict(model=model,messages=messages,**settings)).encode()
        for retry in range(retries):
            if retry and long_game:
                until=time.monotonic()+3600
                while True:
                    try:
                        socket.getaddrinfo(urlsplit(URL).hostname,443)
                        break
                    except OSError:
                        if time.monotonic()>=until:
                            raise RuntimeError('Offline for an hour') from None
                        time.sleep(45)
            req=urllib.request.Request(URL,data=data,headers={'Content-Type':'application/json','Authorization':'Bearer '+key})
            reserve(ledger,limit)
            t=time.monotonic()
            try:
                with urllib.request.build_opener(NoRedirect).open(req,timeout=1200) as response:
                    obj=json.load(response)
                break
            except (OSError,ValueError,http.client.HTTPException) as err:
                code=getattr(err,'code',0)
                if code == 403 and isinstance(err, urllib.error.HTTPError):
                    request_id = err.headers.get('x-oneapi-request-id','')
                    if request_id.isalnum():
                        print('HTTP 403. Request ID', request_id, flush=True)
                if code in (400,401,402,403,404) or retry==retries-1:
                    raise RuntimeError(f'API failed ({code})') from None
                time.sleep(min(600,30*2**retry) if long_game else 2**retry)
        usage=obj.get('usage') or {}
        choice=obj['choices'][0]
        msg=choice['message']
        details=usage.get('completion_tokens_details') or {}
        reasoning=details.get('reasoning_tokens',usage.get('reasoning_tokens'))
        evidence=bool(msg.get('reasoning_content') or msg.get('reasoning') or reasoning)
        calls.append(dict(model=obj.get('model'),tokens=usage.get('total_tokens'),
                          completion=usage.get('completion_tokens'),reasoningTokens=reasoning,
                          thinkingObserved=evidence,finish=choice.get('finish_reason'),
                          elapsed=round(time.monotonic()-t,3),retries=retry))
        # A forced turn still needs the provider's correct answer. No move
        # is supplied locally, and the independent verifier checks uniqueness.
        forced=(long_game and len(view['legal_actions'])==1 and
                choice.get('finish_reason')=='stop' and obj.get('model')==model)
        if settings.get('reasoning_effort') in ('high','max') and not evidence and not forced:
            # Never accept an unverified decision. A fresh attempt uses exactly
            # the same payload and consumes another slot in the shared ledger.
            if long_game and invalid < 3:
                calls[-1]['rejected'] = 'missing_reasoning'
                continue
            raise RuntimeError('Gateway did not provide evidence of reasoning')
        raw=msg.get('content')
        if choice.get('finish_reason')=='length':
            if invalid==3:
                raise RuntimeError('Provider truncated response repeatedly')
            continue
        try:
            action=json.loads(raw.strip().removeprefix('```json').removesuffix('```').strip())['action']
            if isinstance(action,str) and action in view['legal_actions']:
                if forced and not evidence:
                    calls[-1]['forcedAction']=action
                return action
        except (AttributeError,KeyError,TypeError,ValueError):
            pass
        if forced and not evidence:
            calls[-1]['rejected']='missing_reasoning'
        messages.append({'role':'user','content':'格式或动作无效。请从 legal_actions 原样复制一个字符串，按指定 JSON 格式返回。'})
    raise ValueError('four invalid actions')


def trial(out,model,task,i,key,limit,settings,first_only=False,*,black_depth=3):
    path=out/f'{model}--{task}-{i+1}.json'
    rules=(ROOT/'tasks'/task/'environment/rules.md').read_text()
    row=dict(task=task,model=model,opening=i,seed=SEEDS[i],settings=settings,history=[],requests=[])
    if black_depth!=3:
        if task!='xiangqi' or black_depth!=5:
            raise ValueError('unsupported opponent')
        rules=rules.replace('黑方独立搜索三层','黑方独立搜索五层')
        if '黑方独立搜索五层' not in rules:
            raise ValueError('unexpected rule text')
        row.update(blackDepth=black_depth,rules=rules)
    if path.exists():
        row=json.loads(path.read_text())
        if (row['model'],row['settings'],row['task'],row['opening'],row['seed'])!=(model,settings,task,i,SEEDS[i]):
            raise ValueError('incompatible checkpoint')
        if row.get('blackDepth',3)!=black_depth or row.get('rules',rules)!=rules:
            raise ValueError('incompatible opponent')
        if row.get('score') or (first_only and row['history']):
            return
    with driver() as send:
        result=send(task=task,opening=i,seed=SEEDS[i],blackDepth=black_depth)
        for old in row['history']:
            result=send(action=old['action'])
            if result['receipt']!=old:
                raise ValueError('world version mismatch')
        while result['view']:
            stats=[]
            action=choose(model,rules,result['view'],key,stats,out/'requests.count',limit,settings,long_game=black_depth==5)
            row['requests'].append(stats)
            result=send(action=action)
            row['history'].append(result['receipt'])
            if result['score']:
                row['score']=result['score']
            tmp=path.with_suffix('.part')
            tmp.write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n')
            tmp.replace(path)
            if black_depth==5:
                print('Opening',i,'round',len(row['history']),action,result['receipt']['reply'],
                      'nodes',result['receipt']['blackNodes'],'reasoning',stats[-1]['reasoningTokens'],flush=True)
            if first_only:
                print('First action verified',model,stats[-1],flush=True)
                return
    print(path.name,row['score'],flush=True)


