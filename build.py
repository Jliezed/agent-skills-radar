"""Build the dashboard data: search GitHub, tag repos, save a star snapshot,
compute star growth and write:
    docs/data/repos.json          what the page loads
    data/repos.csv                one row per repo, for analysis
    data/star_history/YYYY-MM.csv one row per repo per day (date, repo, stars)
    data/excluded.csv             repos the search found that aren't about skills (see skill_check.py)

Run daily by .github/workflows/update.yml, or locally:
    python build.py
    python build.py --classifier rules          # never call the Claude API
    python build.py --raw-cache /tmp/raw.json   # reuse a previous search (for development)
"""

import argparse
import csv
import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()  # reads .env if present; never overrides variables already set

from classify import AGENTS, CATEGORY_NAMES, classify
from github_search import DEFAULT_QUERIES, GitHubClient, collect, get_token
from skill_check import KINDS, check_repos

ROOT = Path(__file__).parent
HISTORY_DIR = ROOT / "data" / "star_history"
REPOS_CSV = ROOT / "data" / "repos.csv"
README = ROOT / "README.md"
CACHE_PATH = ROOT / "data" / "classifications.json"
SKILL_CHECK_PATH = ROOT / "data" / "skill_check.json"
OVERRIDES_PATH = ROOT / "data" / "overrides.csv"
EXCLUDED_CSV = ROOT / "data" / "excluded.csv"
OUT_DIR = ROOT / "docs" / "data"
WINDOWS = {"7d": 7, "30d": 30}


HISTORY_FIELDS = ["date", "repo", "stars"]


def read_history_file(path):
    with path.open(newline="", encoding="utf-8") as f:
        return [(row["date"], row["repo"], int(row["stars"])) for row in csv.DictReader(f)]


def save_snapshot(repos, today):
    """Add today's star counts to this month's history CSV (replacing any earlier run today)."""
    HISTORY_DIR.mkdir(parents=True, exist_ok=True)
    path = HISTORY_DIR / f"{today:%Y-%m}.csv"
    day = today.isoformat()
    rows = [r for r in read_history_file(path) if r[0] != day] if path.exists() else []
    rows += [(day, r["full_name"], r["stargazers_count"]) for r in repos]
    rows.sort(key=lambda r: (r[0], r[1].lower()))
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(HISTORY_FIELDS)
        w.writerows(rows)
    return path


def load_history(today):
    """{date: {full_name: stars}} for every snapshot before today."""
    history = {}
    for path in sorted(HISTORY_DIR.glob("*.csv")):
        for day, repo, stars in read_history_file(path):
            d = date.fromisoformat(day)
            if d < today:
                history.setdefault(d, {})[repo] = stars
    return history


REPO_FIELDS = [
    "repo", "url", "description", "kind", "skill_files", "stars", "stars_7d", "stars_30d", "forks", "agents", "category",
    "category_source", "language", "topics", "created", "last_push", "license", "fork", "archived",
    "matched_queries",
]


def csv_text(s):
    """Third-party text made safe for a CSV cell: a leading = + - @ would make Excel run it as a formula."""
    s = " ".join((s or "").split())
    return "'" + s if s[:1] in ("=", "+", "-", "@") else s


def write_repos_csv(repos):
    """One row per repo. Lists (agents, topics, queries) are joined with '; '."""
    REPOS_CSV.parent.mkdir(parents=True, exist_ok=True)
    with REPOS_CSV.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(REPO_FIELDS)
        for r in repos:
            w.writerow([
                r["full_name"], r["html_url"], csv_text(r.get("description")),
                r["kind"], "" if r["skill_files"] is None else r["skill_files"],
                r["stargazers_count"], r["gain_7d"], r["gain_30d"], r["forks_count"],
                "; ".join(r["agents"]), r["category"], r["category_by"], r.get("language") or "",
                csv_text("; ".join(r.get("topics") or [])), r["created_at"][:10], (r.get("pushed_at") or "")[:10],
                (r.get("license") or {}).get("spdx_id") or "", r.get("fork", False), r.get("archived", False),
                "; ".join(r["matched_queries"]),
            ])


def write_excluded_csv(repos):
    """The repos the skill check left out, so anyone can see what was dropped."""
    with EXCLUDED_CSV.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["repo", "stars", "skill_files", "description"])
        for r in repos:
            w.writerow([r["full_name"], r["stargazers_count"], "" if r["skill_files"] is None else r["skill_files"],
                        csv_text(r.get("description"))])


def pick_baseline(history, today, days):
    """Latest snapshot at least `days` old; else the oldest one (partial window)."""
    if not history:
        return None
    target = today - timedelta(days=days)
    older = [d for d in history if d <= target]
    return max(older) if older else min(history)


def add_gains(repos, history, today):
    baselines = {}
    for key, days in WINDOWS.items():
        base = pick_baseline(history, today, days)
        baselines[key] = {"date": base.isoformat(), "days": (today - base).days} if base else None
        snap = history.get(base, {})
        for r in repos:
            gain = None
            if base:
                created = date.fromisoformat(r["created_at"][:10])
                if r["full_name"] in snap:
                    gain = r["stargazers_count"] - snap[r["full_name"]]
                elif created > base:
                    gain = r["stargazers_count"]  # created after the baseline: every star is new
            r[f"gain_{key}"] = gain
    return baselines


def slim(r):
    return {
        "name": r["full_name"],
        "desc": (r.get("description") or "")[:300],
        "stars": r["stargazers_count"],
        "forks": r["forks_count"],
        "lang": r.get("language") or "",
        "topics": r.get("topics") or [],
        "created": r["created_at"][:10],
        "pushed": (r.get("pushed_at") or "")[:10],
        "license": (r.get("license") or {}).get("spdx_id") or "",
        "fork": bool(r.get("fork")),
        "archived": bool(r.get("archived")),
        "agents": r["agents"],
        "cat": r["category"],
        "kind": r["kind"],
        "g7": r["gain_7d"],
        "g30": r["gain_30d"],
    }


README_START, README_END = "<!-- live:start -->", "<!-- live:end -->"
_MD_SPECIAL = str.maketrans({c: "\\" + c for c in "\\`*_{}[]()<>#+-!|~&"})  # \& stops &commat; and other entities
# GitHub turns bare URLs, www. addresses, emails and @mentions into links even when escaped.
_AUTOLINK = re.compile(r"(?:https?|ftp)://\S*|www\.\S*|[\w.+-]*@[\w.@-]*", re.I)  # @… also catches @mentions


def strip_links(s):
    """Remove URLs, www. addresses and emails, again until none is left (removing one can form another)."""
    while True:
        out = _AUTOLINK.sub(" ", s)
        if out == s:
            return s
        s = out


def md_text(s, limit=None):
    """Third-party text made safe for a Markdown table cell (no links, images or HTML)."""
    s = " ".join(strip_links(s or "").split()).rstrip(" :-–—·|")
    if limit and len(s) > limit:
        s = s[: limit - 1].rstrip() + "…"
    return s.translate(_MD_SPECIAL)


def compact(n):
    return f"{n / 1e6:.1f}M".replace(".0M", "M") if n >= 1e6 else f"{n / 1e3:.1f}K".replace(".0K", "K") if n >= 1e4 else f"{n:,}"


def update_readme(repos, baselines, today, min_stars, top=10):
    """Rewrite the section between the live markers in README.md with today's numbers."""
    if not README.exists():
        return
    text = README.read_text(encoding="utf-8")
    if README_START not in text or README_END not in text:
        return
    repos = [r for r in repos if r["kind"] != "product"]  # the README counts skills and what's about them
    stars = sum(r["stargazers_count"] for r in repos)
    new30 = sum(1 for r in repos if (today - date.fromisoformat(r["created_at"][:10])).days <= 30)
    claude = sum(1 for r in repos if "Claude" in r["agents"])
    cards = [
        ("📦", f"{len(repos):,}", f"repos with {min_stars}+ stars"),
        ("⭐", compact(stars), "stars in total"),
        ("🤖", f"{claude:,}", "target Claude"),
        ("🌱", f"{new30:,}", "new in the last 30 days"),
    ]
    lines = [
        "<table><tr>",
        *(f'<td align="center" width="25%">{icon}<br><b><big>{value}</big></b><br><sub>{label}</sub></td>'
          for icon, value, label in cards),
        "</tr></table>",
        "",
        f"<sub>🕒 Updated {today:%B} {today.day}, {today.year}</sub>",
        "",
    ]
    medal = lambda i: {1: "🥇", 2: "🥈", 3: "🥉"}.get(i, str(i))
    base = baselines.get("7d")
    ranked = sorted((r for r in repos if (r["gain_7d"] or 0) > 0), key=lambda r: r["gain_7d"], reverse=True)[:top]
    if base and ranked:
        days = "day" if base["days"] == 1 else f"{base['days']} days"
        lines += [f"### 🔥 Trending: most stars gained in the last {days}", "",
                  "| | Repository | What it does | Gained | Stars |", "|:-:|---|---|--:|--:|"]
        for i, r in enumerate(ranked, 1):
            lines.append(f"| {medal(i)} | [**{md_text(r['full_name'])}**]({r['html_url']}) | {md_text(r.get('description'), 90)} "
                         f"| 📈 +{r['gain_7d']:,} | ⭐ {compact(r['stargazers_count'])} |")
    else:  # no history yet, or no repo gained stars
        lines += ["### 🏆 Most starred", "", "| | Repository | What it does | Stars |", "|:-:|---|---|--:|"]
        for i, r in enumerate(repos[:top], 1):
            lines.append(f"| {medal(i)} | [**{md_text(r['full_name'])}**]({r['html_url']}) | {md_text(r.get('description'), 90)} "
                         f"| ⭐ {compact(r['stargazers_count'])} |")
    head, rest = text.split(README_START, 1)
    tail = rest.split(README_END, 1)[1]
    README.write_text(f"{head}{README_START}\n{chr(10).join(lines)}\n{README_END}{tail}", encoding="utf-8")


def own_repo_stars():
    """This project's own repo and star count, for the dashboard's star button (only in GitHub Actions)."""
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not repo:
        return None
    try:
        r = GitHubClient(get_token()).request(f"https://api.github.com/repos/{repo}")
        return {"repo": repo, "stars": r.json()["stargazers_count"]} if r.status_code == 200 else None
    except Exception as e:  # never fail the daily build over a button
        print(f"Couldn't read this repo's own stars: {e}")
        return None


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--min-stars", type=int, default=50)
    p.add_argument("--classifier", choices=["auto", "claude", "rules"], default="auto",
                   help="auto = Claude API if ANTHROPIC_API_KEY is set, else keyword rules")
    p.add_argument("--max-claude", type=int, default=500, help="max repos sent to Claude per run")
    p.add_argument("--max-scans", type=int, default=500, help="max repo file trees read per run")
    p.add_argument("--raw-cache", help="JSON file: load search results from it if it exists, else save them there")
    args = p.parse_args()

    today = datetime.now(timezone.utc).date()

    raw = Path(args.raw_cache) if args.raw_cache else None
    if raw and raw.exists():
        repos = json.loads(raw.read_text())
        print(f"Loaded {len(repos)} repos from {raw}")
    else:
        repos = collect(DEFAULT_QUERIES, args.min_stars)
        if raw:
            raw.write_text(json.dumps(repos))

    kinds = check_repos(repos, SKILL_CHECK_PATH, OVERRIDES_PATH, today, max_scans=args.max_scans)
    excluded = [r for r in repos if r["kind"] == "excluded"]
    write_excluded_csv(excluded)
    repos = [r for r in repos if r["kind"] != "excluded"]
    print("Kinds: " + ", ".join(f"{n} {k}" for k, n in kinds.items()))

    counts = classify(repos, CACHE_PATH, mode=args.classifier, max_repos=args.max_claude)
    history = load_history(today)
    baselines = add_gains(repos, history, today)
    save_snapshot(repos, today)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    data = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "license": "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Credit: Agent Skills on GitHub, "
                   "https://github.com/Jliezed/agent-skills-radar. Repo names and descriptions belong to their authors.",
        "self": own_repo_stars(),
        "min_stars": args.min_stars,
        "first_snapshot": min(history).isoformat() if history else today.isoformat(),
        "baselines": baselines,
        "classified_by": counts,
        "agents": AGENTS,
        "kinds": KINDS,
        "categories": CATEGORY_NAMES,
        "repos": [slim(r) for r in repos],
    }
    (OUT_DIR / "repos.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    write_repos_csv(repos)
    update_readme(repos, baselines, today, args.min_stars)
    print(f"\n{len(repos)} repos -> {OUT_DIR / "repos.json"}, {REPOS_CSV}, {HISTORY_DIR}/  "
          f"(categories: {counts['claude']} by Claude, {counts['rules']} by rules)")


if __name__ == "__main__":
    main()
