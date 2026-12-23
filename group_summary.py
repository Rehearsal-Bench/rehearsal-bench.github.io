"""Write an offline comparison of matched, verified sets only."""
import json
from statistics import mean
from report import chess_traces
from xiangqi_depth5 import ROOT, RUNS, RANKED, HIGH, group_folder

NAMES = ('标准开局', '中炮对屏风马', '挺兵开局')


def result(games):
    counts = [sum(g['score']['points']==p for g in games) for p in (1, .5, 0)]
    return ' / '.join(map(str, counts)), mean(g['score']['points'] for g in games)


def main():
    dest = ROOT/'results'
    trials = chess_traces(dest)
    groups = sorted({g['group'] for g in trials})
    lines = ['# 中国象棋 · 五层搜索分组实验', '',
             f'两款模型各执红 {len(trials)//2} 盘，已核验 {len(groups)} 组。每组各走三种固定开局，黑方为相同的五层搜索引擎。每次模型决策独立请求，客户端不指定温度或输出长度。相同开局可能产生相同棋谱。', '',
             '红胜计 1 分，和棋计 0.5 分，黑胜计 0 分。只汇总双方各三盘均通过独立棋规、五层重放和任务裁判核验的组。回合数不含预置着法。', '',
             '| 红方 | 胜 / 和 / 负 | 场均分 | 平均回合 | 不同棋谱 |',
             '|---|---:|---:|---:|---:|']
    for run in RANKED:
        games = [g for g in trials if g['run']==run]
        unique = {(g['opening'],tuple(h['action'] for h in g['history'])) for g in games}
        wdl, points = result(games)
        rounds = mean(g['score']['rounds'] for g in games)
        lines.append(f"| {games[0]['label']} | {wdl} | {points:.3f} | {rounds:.1f} | {len(unique)} |")
    lines += ['', '| 组别 | 红方 | '+' | '.join(NAMES)+' | 胜 / 和 / 负 | 场均分 | 请求 | 总 tokens |',
              '|---|---|---:|---:|---:|---:|---:|---:|---:|']
    sent = 0
    tokens = []
    for group in groups:
        for run in RANKED:
            games = [g for g in trials if g['run']==run and g['group']==group]
            wdl,points = result(games)
            folder=group_folder(group)
            summary=json.loads((folder/RUNS[run][2]).read_text())
            if group>1:
                sent+=summary['sent']
                tokens.append(summary['tokens'])
            report=folder/('ASTRA-HIGH-DEPTH5.md' if run==HIGH else 'DEPTH5.md')
            cells=[str(group),f"[{games[0]['label']}]({report.relative_to(dest)})"]
            for g in games:
                s=g['score']
                outcome={1:'胜',.5:'和',0:'负'}[s['points']]
                cells.append(f"[{outcome} · {s['rounds']}](../site/xiangqi.html?trial={g['trialId']})")
            cells+=[wdl,f'{points:.3f}',str(summary['sent']),str(summary['tokens'] or '未报告')]
            lines.append('| '+' | '.join(cells)+' |')
    if tokens:
        total=f'{sum(tokens):,}' if all(isinstance(n,int) for n in tokens) else '未完整报告'
        lines+=['',f'第 1 组以外已入榜的新增实验共记录 {sent:,} 次请求，已保存响应的总 token 数为 {total}。请求数含重试。实际计费以服务商账单为准。']
    lines+=['','不同棋谱按开局和红方完整着法序列去重，黑方应着由同一引擎确定。模型可能重复相同选择，场均分仍按实际对局数计算。本实验不估算等级分。']
    forced=[(g['group'],NAMES[g['opening']],r) for g in trials for r in g['forcedRounds']]
    if forced:
        lines+=['','## 唯一合法着法与推理信号','',
                '以下回合已请求 High，接口未返回推理信号。模型自行提交着法，另以独立棋规确认该局面只有一个合法选择。有多种选择时未采纳缺少推理信号的响应。中断后重新发起的请求计入请求次数，未保存响应的用量不计入 token 汇总。','']
        lines += [f'- 第 {g} 组 · {name} · 第 {r} 回合' for g,name,r in forced]
    (dest/'GROUPS.md').write_text('\n'.join(lines)+'\n')


if __name__=='__main__':
    main()
