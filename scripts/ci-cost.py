#!/usr/bin/env python3
"""GitHub Actions の今月の使用量（分）を、ワークフロー別に数える。
12/24 パールさん：Actions の予算を使い切って点検が止まった。止まってから気づかないよう、週1回これを回し、
月の無料分に対する割合が 50% を超えたら警告、80% を超えたら赤（= GitHub からメールが届く）にする。
・Mac 機（ios）は料金が10倍なので 10 倍で数える。時間は「開始〜終了」なので、請求とは少しずれる（多めに出る）。
・使い方: python3 scripts/ci-cost.py <owner/repo> [月の無料分(分)]   要 gh（GH_TOKEN）
"""
import json, subprocess, sys, datetime, collections, os
repo = sys.argv[1]; limit = float(sys.argv[2]) if len(sys.argv) > 2 else float(os.environ.get('CI_MIN_LIMIT', '2000'))
MAC = {'ios'}  # Mac 機で動く（料金10倍）
now = datetime.datetime.now(datetime.timezone.utc); since = now.strftime('%Y-%m-01')
tot = collections.defaultdict(lambda: [0, 0.0]); page = 1
while page <= 30:
    r = subprocess.run(['gh', 'api', f'repos/{repo}/actions/runs?per_page=100&page={page}&created=%3E%3D{since}'], capture_output=True, text=True)
    try: runs = json.loads(r.stdout).get('workflow_runs', [])
    except Exception: print('取得できません:', r.stderr[:200]); sys.exit(2)
    if not runs: break
    for x in runs:
        if not x.get('run_started_at'): continue
        a = datetime.datetime.fromisoformat(x['run_started_at'].replace('Z', '+00:00')); b = datetime.datetime.fromisoformat(x['updated_at'].replace('Z', '+00:00'))
        m = max((b - a).total_seconds(), 0) / 60 * (10 if x['name'] in MAC else 1)
        tot[x['name']][0] += 1; tot[x['name']][1] += m
    page += 1
used = sum(v[1] for v in tot.values()); pct = used / limit * 100
lines = [f'## Actions 今月の使用量（{repo}）：約 {used:.0f} 分 / {limit:.0f} 分（{pct:.0f}%）', '', '| ワークフロー | 回数 | 分（Macは10倍） |', '|---|---|---|']
for k, v in sorted(tot.items(), key=lambda kv: -kv[1][1])[:10]: lines.append(f'| {k} | {v[0]} | {v[1]:.0f} |')
out = '\n'.join(lines); print(out)
if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf8').write(out + '\n')
if pct >= 80: print(f'::error::今月の Actions が {pct:.0f}% です。上位のワークフローの回し方を減らしてください'); sys.exit(1)
if pct >= 50: print(f'::warning::今月の Actions が {pct:.0f}% です')
