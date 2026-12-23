"""Offline audit of a complete five-ply set. Never call a provider."""
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import json
import sys
from hashlib import sha256
from evaluate import SEEDS, MAX_SETTINGS
from report import forced_rounds, verify_task, check, replay, write_traces
from xiangqi_depth5 import MODEL, RUNS, ROOT, HIGH, HIGH_SETTINGS, model_for, select_run, group_folder, GROUPS, RANKED

OPENINGS = ['标准开局', '中炮对屏风马', '挺兵开局']
RESULTS = ROOT/'results'


def verify(i, *, run=MODEL, group=1):
    model = model_for(run)
    out, settings, _, _ = RUNS[run]
    out = group_folder(group)/out.name
    row = json.loads((out/f'{model}--xiangqi-{i+1}.json').read_text())
    rules = (ROOT/'tasks/xiangqi/environment/rules.md').read_text().replace('搜索三层','搜索五层')
    if row['rules'] != rules or row['blackDepth'] != 5:
        raise ValueError('opponent or prompt mismatch')
    if (row['task'],row['model'],row['settings'],row['opening'],row['seed']) != (
            'xiangqi',model,settings,i,SEEDS[i]):
        raise ValueError('trial mismatch')
    if not row.get('score') or len(row['history']) != len(row['requests']):
        raise ValueError('incomplete trial')
    check(row)
    for step, calls in zip(row['history'],row['requests']):
        if step['blackDepth'] != 5 or bool(step['blackNodes']) != bool(step['reply']):
            raise ValueError('missing depth evidence')
        if not calls or calls[-1]['finish']=='length' or not calls[-1]['model']:
            raise ValueError('response mismatch')
    if settings in (MAX_SETTINGS, HIGH_SETTINGS):
        forced_rounds(row)
    if not replay(row):
        raise ValueError('incomplete replay')
    print('Replayed', model, OPENINGS[i], row['score'], flush=True)
    return row


def write_report(summary, games, run, group=1):
    model = summary['model']
    out, settings, _, _ = RUNS[run]
    grade = summary['chess']
    mode = '开启 Max 思考' if settings == MAX_SETTINGS else '使用接口默认推理设置'
    if run == HIGH:
        mode = '请求高档推理（reasoning_effort=high）'
    suffix = ' --effort high' if run == HIGH else ''
    title = model + (' · High' if run == HIGH else ' · Max' if run == MODEL else '') + f' · 第 {group} 组'
    lines = [f'# {title} 对五层象棋引擎', '',
             f"红方 {grade['wins']} 胜 {grade['draws']} 和 {grade['losses']} 负，场均 {grade['mean_points']:.3f} 分，平均 {grade['mean_rounds']:.2f} 回合。", '',
             f'红方{mode}，客户端未指定温度或输出长度。模型只看规则、当前观测、合法着法和近期历史。黑方在红方落子后独立搜索五个半回合，依次为黑、红、黑、红、黑。', '',
             '| 开局 | 终局 | 黑方搜索节点 |', '|---|---|---:|']
    for i, row in enumerate(games):
        score = row['score']
        label = f"{score['outcome']} · {score['rounds']} 回合 · {score['reason']}"
        nodes = sum(h['blackNodes'] for h in row['history'])
        lines.append(f'| {OPENINGS[i]} | [{label}]({out.name}/{model}--xiangqi-{i+1}.json) | {nodes:,} |')
    lines += ['', '胜、和、负分别计 1、0.5、0 分。将死或困毙判负，同一局面同一行棋方累计出现三次或连续 120 着无吃子判和。未设置总回合上限。统计不含预置开局。本组每个开局各一盘。', '',
              f"黑方应着 {summary['blackReplies']} 次，搜索 {summary['nodes']:,} 个节点。每步 blackNodes 记录黑方实战搜索节点。line、score 和 loss 为本地三层红方分析，不参与黑方选着。", '',
              f"记录请求 {summary['sent']} 次，落子 {summary['decisions']} 次，收到 {summary['responses']} 份模型响应。服务端截断 {summary['truncated']} 次。服务端返回标识为 {', '.join(summary['returned'])}。"]
    for key, title in [('tokens','总 token 数'), ('completionTokens','输出 token 数'), ('reasoningTokens','推理 token 数')]:
        value = summary[key]
        lines.append(f'接口报告的{title}为 {value:,}。' if value is not None else f'接口未完整报告{title}。')
    if run == HIGH:
        lines += ['', f"在 {summary['responses']} 次响应中，{summary['observed']} 次检测到非空推理字段或正数推理 token 计数。仅保存计数和布尔标记。请求档位不代表服务端对实际算力的确认。"]
    if summary.get('rejectedUnconfirmed'):
        lines.append(f"已保存响应中有 {summary['rejectedUnconfirmed']} 次缺少推理信号，均已舍弃并重新请求。")
    if settings in (MAX_SETTINGS,HIGH_SETTINGS):
        for row in games:
            turns=forced_rounds(row)
            if turns:
                lines.append(OPENINGS[row['opening']]+'第 '+ '、'.join(map(str,turns))+' 回合只存在一种合法着法。已按指定档位请求，模型自行返回唯一合法着法，未检测到推理信号。')
    if group > 1:
        suffix += f' --group {group}'
    lines += ['计费以账户账单为准。', '',
              f'三局均已核验五层引擎应着、独立棋规与任务裁判。运行 `python3 -B report_depth5.py --model {model}{suffix}` 可离线重建报告和回放。']
    filename = 'DEPTH5.md' if model == MODEL else 'ASTRA-HIGH-DEPTH5.md' if run == HIGH else 'ASTRA-DEPTH5.md'
    (group_folder(group)/filename).write_text('\n'.join(lines)+'\n')


def audit(run, group=1):
    model = model_for(run)
    out, settings, filename, _ = RUNS[run]
    out = group_folder(group)/out.name
    with ThreadPoolExecutor(max_workers=3) as pool:
        current = list(pool.map(partial(verify, run=run, group=group), range(3)))
    grade = verify_task('xiangqi', current, black_depth=5)
    responses = [a for row in current for calls in row['requests'] for a in calls]
    replies = [h for row in current for h in row['history'] if h['reply']]
    total = int((out/'requests.count').read_text())
    if total < sum(a['retries']+1 for a in responses):
        raise ValueError('request count mismatch')

    def token_total(key):
        values = [a[key] for a in responses]
        return sum(values) if all(isinstance(v, int) for v in values) else None

    summary = dict(model=model,blackDepth=5,settings=settings,
                   returned=sorted({a['model'] for a in responses}),
                   scores=[r['score'] for r in current],chess=grade,
                   sent=total,responses=len(responses),decisions=sum(len(r['history']) for r in current),
                   tokens=token_total('tokens'),reasoningTokens=token_total('reasoningTokens'),
                   truncated=sum(a['finish']=='length' for a in responses),
                   blackReplies=len(replies),nodes=sum(h['blackNodes'] for h in replies))
    summary['observed'] = sum(a['thinkingObserved'] for a in responses)
    summary['rejectedUnconfirmed'] = sum(a.get('rejected')=='missing_reasoning' for a in responses)
    summary['completionTokens'] = token_total('completion')
    if group > 1:
        summary['group']=group
        summary['files']=[sha256((out/f'{model}--xiangqi-{i+1}.json').read_bytes()).hexdigest() for i in range(3)]
    write_report(summary, current, run, group)
    dest=group_folder(group)/filename
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
    tmp.replace(dest)
    print('Verified', group, model, grade, flush=True)


def main():
    if sys.argv[1:]==['--ready']:
        for group in list(GROUPS)[1:]:
            for run in RANKED:
                folder=group_folder(group)
                out,_,filename,_=RUNS[run]
                if (folder/filename).exists():
                    continue
                paths=[folder/out.name/f'{model_for(run)}--xiangqi-{i+1}.json' for i in range(3)]
                if all(p.exists() and json.loads(p.read_text()).get('score') for p in paths):
                    audit(run, group)
    else:
        run,group=select_run(with_group=True)
        audit(run, group)
    write_traces(RESULTS)


if __name__=='__main__':
    main()
