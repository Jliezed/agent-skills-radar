"""Tell real skill repos apart from repos that only matched a topic or a keyword.

The search finds any repo with the `agent-skills` topic or the right words, which lets in
apps like a resume builder that keeps two skills for its own contributors. So we also look
at what each repo contains (its file tree, one API call per repo, cached) and what it says
about itself (name and description, not the topics that let it in), and give it a kind:

    skill     it has a Claude plugin manifest (made to be installed in Claude Code), or it
              publishes skills (a SKILL.md outside hidden folders), or keeps them in
              .claude/ or .agents/, and says it is about skills or agents
    about     no skill files, but it is about skills: lists, specs, guides, skill managers
    product   a product that also ships a skill, but has no plugin manifest and doesn't
              present itself as a skill
              (kept, hidden by default on the dashboard, left out of the README numbers)
    excluded  none of the above: removed from the list

data/overrides.csv (repo,kind,note) forces a kind for repos the rules get wrong.
"""

import csv
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import requests

from github_search import GitHubClient, get_token

KINDS = ["skill", "about", "product"]  # plus "excluded", which never reaches the output

HIDDEN_DIR = re.compile(r"(^|/)\.[^/]+/")  # .claude/skills/..., .agents/skills/...
SKILL_TEXT = re.compile(r"skill|技能|スキル|스킬", re.I)
AGENT_TEXT = re.compile(
    r"claude|codex|cursor|gemini|copilot|opencode|openclaw|windsurf|\bcline\b|\bagents?\b|agentic", re.I)

RECHECK_DAYS = 14  # re-read a tree when the repo was pushed since, at most this often


def scan_tree(client, full_name):
    """Count the SKILL.md files in a repo's default branch, split by hidden folder or not."""
    r = client.request(f"https://api.github.com/repos/{full_name}/git/trees/HEAD", {"recursive": "1"})
    if r.status_code != 200:
        return {"error": r.status_code}
    data = r.json()
    paths = [t["path"] for t in data.get("tree", [])]
    skills = [p for p in paths if p.rsplit("/", 1)[-1].lower() == "skill.md"]
    hidden = sum(1 for p in skills if HIDDEN_DIR.search(p))
    return {
        "public": len(skills) - hidden,
        "hidden": hidden,
        "plugin": any(".claude-plugin/" in p and p.endswith(("plugin.json", "marketplace.json")) for p in paths),
        "truncated": bool(data.get("truncated")),
    }


def describes_itself(repo, pattern):
    text = f"{repo['name'].replace('-', ' ').replace('_', ' ')} {repo.get('description') or ''}"
    return bool(pattern.search(text))


def kind_of(repo, scan):
    """The kind of a repo, from its scan (None when it couldn't be read)."""
    talks_skills = describes_itself(repo, SKILL_TEXT)
    talks_agents = talks_skills or describes_itself(repo, AGENT_TEXT)
    if not scan or "error" in scan:
        return "skill" if talks_agents else "product"  # unknown: keep it, never drop on missing data
    if scan["plugin"]:  # only added to make the repo installable in Claude Code
        return "skill"
    if scan["public"]:
        return "skill" if talks_agents else "product"
    if scan["hidden"]:
        return "skill" if talks_agents else "excluded"
    if talks_skills:
        return "about"
    if scan["truncated"]:  # huge tree, skill files may be past the cut
        return "product"
    return "excluded"


def load_overrides(path):
    if not path.exists():
        return {}
    with path.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if (r.get("repo") or "").strip() and not r["repo"].startswith("#")]
    bad = [r["repo"] for r in rows if r["kind"].strip() not in KINDS + ["excluded"]]
    if bad:
        raise ValueError(f"{path}: unknown kind for {', '.join(bad)} (use {', '.join(KINDS)} or excluded)")
    return {r["repo"].strip().lower(): r["kind"].strip() for r in rows}


def check_repos(repos, cache_path, overrides_path, today, max_scans=500):
    """Set repo['kind'] and repo['skill_files'] on every repo, scanning trees that are new
    or changed (at most max_scans per run, new repos first). Returns counts by kind."""
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    overrides = load_overrides(overrides_path)

    def stale(r):
        c = cache.get(r["full_name"].lower())
        if not c or "error" in c:
            return True
        pushed_since = (r.get("pushed_at") or "")[:10] > c["checked"]
        return pushed_since and date.fromisoformat(c["checked"]) <= today - timedelta(days=RECHECK_DAYS)

    todo = sorted((r for r in repos if stale(r)), key=lambda r: r["full_name"].lower() in cache)[:max_scans]
    if todo:
        client = GitHubClient(get_token())
        print(f"Reading {len(todo)} file trees ...", file=sys.stderr)

        def scan(r):
            try:
                return r, scan_tree(client, r["full_name"])
            except (requests.RequestException, RuntimeError) as e:
                return r, {"error": type(e).__name__}

        with ThreadPoolExecutor(4) as pool:
            for r, result in pool.map(scan, todo):
                cache[r["full_name"].lower()] = {"checked": today.isoformat(), **result}

    counts = {k: 0 for k in KINDS + ["excluded"]}
    for r in repos:
        scan = cache.get(r["full_name"].lower())
        r["kind"] = overrides.get(r["full_name"].lower()) or kind_of(r, scan)
        r["skill_files"] = (scan["public"] + scan["hidden"]) if scan and "error" not in scan else None
        counts[r["kind"]] += 1

    live = {r["full_name"].lower() for r in repos}
    cache = {k: v for k, v in sorted(cache.items()) if k in live}
    lines = [f"{json.dumps(k)}:{json.dumps(v, separators=(',', ':'))}" for k, v in cache.items()]
    cache_path.write_text("{\n" + ",\n".join(lines) + "\n}\n")  # one repo per line, for readable diffs
    return counts

