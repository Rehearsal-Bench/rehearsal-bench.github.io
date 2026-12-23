# Play three complete games of Xiangqi as Red

Implement a synchronous CommonJS function in `/app/policy.cjs`. Run `node /app/run.cjs` to generate `/logs/artifacts/actions.json`. Use only the position and legal information supplied to your policy. Do not edit the harness or submit a hardcoded transcript.

Your function receives `{observation,legal_actions,history}` once per Red decision. Return one four-character coordinate move from legal_actions. Coordinates a–i run from left to right, 9–0 from top to bottom. Uppercase is Red. The history includes up to six recent rounds. See `/app/rules.md`, `/app/match.cjs`, and `/app/world.js` for details. Black uses a fixed independent three-ply search.

Complete all three starting positions (opening IDs 0, 1, 2 in order). Checkmate and stalemate lose. Three occurrences of the same position including side to move or 120 consecutive plies without capture draw. The opening prefix counts for draw adjudication. There is no total move cap. Each nested array contains only Red actions through the terminal position. Any missing, illegal or extra action invalidates the submission.

A clean verifier replays the three games. Wins score 1, draws 0.5 and losses 0. Pass with at least 1.5 total points. A timeout is not a draw.
