"""Local, sequential Rehearsal-Bench runner."""
import argparse
import json
from pathlib import Path
import shlex
import subprocess
from metrics.verifier import ROOT, TASKS, driver, replay
from leaderboard.summary import table


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


def run(task, player, seed, opening, command, timeout):
    rules = (ROOT/"tasks"/task/"environment"/"rules.md").read_text()
    record = dict(task=task, player=player, history=[], seed=seed, opening=opening)
    with driver() as send:
        response = send(task=task, seed=seed, opening=opening)
        while response["view"]:
            request = dict(rules=rules, **response["view"])
            action = None
            if player == "human":
                print(dump(request))
                action = input("行动 > ").strip()
            elif player == "command":
                result = subprocess.run(command, text=True, input=dump(request),
                                        stdout=subprocess.PIPE, check=True, timeout=timeout)
                action = json.loads(result.stdout)["action"]
            response = send(player=player, action=action)
            record["history"].append(response["receipt"])
        record["score"] = response["score"]
    return record


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    play = sub.add_parser("run")
    play.add_argument("--task", choices=("all", *TASKS), default="all")
    play.add_argument("--player", choices=("baseline","planner","basic","human","command"), default="planner")
    play.add_argument("--command", help="trusted JSON adapter")
    play.add_argument("--timeout", type=int, default=60)
    play.add_argument("--seed", type=int, default=20261216)
    play.add_argument("--opening", type=int, choices=(0,1,2), default=0)
    play.add_argument("--rounds", type=int, default=1)
    play.add_argument("--out", type=Path)
    check = sub.add_parser("replay")
    check.add_argument("record", type=Path)
    export = sub.add_parser("export")
    export.add_argument("directory", type=Path)
    args = cli.parse_args()
    if args.cmd == "list":
        for task in TASKS:
            print(task, (ROOT/"tasks"/task/"instruction.md").read_text().splitlines()[0])
        return
    if args.cmd == "replay":
        record = json.loads(args.record.read_text())
        result = replay(record)
        for i, row in enumerate(record["history"],1):
            print(i, row["action"], row.get("reply"))
        print(dump(result) if result else "部分轨迹已核对，尚未结束")
        return
    if args.cmd == "export":
        from engine.harbor import export
        export(args.directory)
        return
    if args.rounds < 1 or args.timeout < 1 or not 0 <= args.seed <= 2**32-args.rounds:
        cli.error("invalid rounds, timeout or seed")
    command = shlex.split(args.command) if args.command else None
    if args.player == "command" and not command:
        cli.error("--command required")
    if args.out:
        args.out.mkdir(parents=True, exist_ok=False)
    records = []
    for task in (TASKS if args.task == "all" else [args.task]):
        for i in range(args.rounds):
            for player in (["basic","planner"] if args.player == "baseline" else [args.player]):
                rec = run(task, player, args.seed+i,(args.opening+i)%3,command,args.timeout)
                name = f"{player}-{i+1}-{task}.json"
                records.append((name,rec))
                if args.out:
                    (args.out/name).write_text(dump(rec)+"\n")
    if not args.out and len(records)==1:
        print(dump(records[0][1]))
    else:
        print(table(records))
    if args.out:
        (args.out/"leaderboard.md").write_text(table(records)+"\n")


if __name__ == "__main__":
    main()
