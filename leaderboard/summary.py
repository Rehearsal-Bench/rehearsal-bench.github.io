from collections import defaultdict
from statistics import mean


def table(records):
    groups = defaultdict(list)
    lines = ["| 策略 | 任务 | 种子 / 开局 | 实际结果 | 记录 |",
         "|---|---|---|---|---|"]
    for path, row in records:
        score = row["score"]
        groups[row["player"], row["task"]].append(score)
        value = f"{score['outcome']} · 平均损失 {score['meanLoss']:.1f}"
        key = row["opening"]
        lines.append(f"| {row['player']} | {row['task']} | {key} | {value} | [{len(row['history'])} 步]({path}) |")
    for (player, task), scores in groups.items():
        points = [s["points"] for s in scores]
        result = (f"胜/和/负 {points.count(1)}/{points.count(0.5)}/{points.count(0)}，"
                  f"场均 {mean(points):.3f} 分，平均 {mean(s['rounds'] for s in scores):.2f} 回合")
        lines.append(f"\n- {player} · {task} · 共 {len(scores)} 轮，{result}")
    return "\n".join(lines)
