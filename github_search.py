"""GitHub repository search with automatic splitting past the 1000-result cap."""

import os
import subprocess
import sys
import time

import requests

API = "https://api.github.com/search/repositories"
MAX_RESULTS_PER_QUERY = 1000  # GitHub search hard limit
STAR_CEILING = 10_000_000

DEFAULT_QUERIES = [
    '"claude skill"',
    '"claude skills"',
    '"agent skills" claude',
    "topic:claude-skills",
    "topic:claude-skill",
    "topic:claude-code-skills",
    "topic:agent-skills",
]


def get_token():
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token:
        return token
    try:
        out = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, timeout=10)
        return out.stdout.strip() or None
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None


class GitHubClient:
    """A GitHub API session that waits out rate limits and retries server errors."""

    def __init__(self, token):
        self.session = requests.Session()
        self.session.headers["Accept"] = "application/vnd.github+json"
        self.session.headers["X-GitHub-Api-Version"] = "2022-11-28"
        if token:
            self.session.headers["Authorization"] = f"Bearer {token}"

    def request(self, url, params=None):
        """GET url and return the response; 4xx errors other than rate limits are returned, not retried."""
        for attempt in range(6):
            r = self.session.get(url, params=params, timeout=60)
            rate_limited = r.status_code == 429 or (
                r.status_code == 403 and (r.headers.get("X-RateLimit-Remaining") == "0" or "Retry-After" in r.headers))
            if rate_limited:
                reset = r.headers.get("X-RateLimit-Reset")
                retry_after = r.headers.get("Retry-After")
                if retry_after:
                    wait = int(retry_after)
                elif reset:
                    wait = max(int(reset) - int(time.time()), 1)
                else:
                    wait = 30 * (attempt + 1)
                print(f"  rate limited, waiting {wait + 1}s ...", file=sys.stderr)
                time.sleep(wait + 1)
                continue
            if r.status_code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            return r
        raise RuntimeError(f"Giving up on {url} after retries")

    def get(self, q, page=1, per_page=100):
        params = {"q": q, "sort": "stars", "order": "desc", "per_page": per_page, "page": page}
        r = self.request(API, params)
        if r.status_code != 200:
            raise RuntimeError(f"GitHub API error {r.status_code}: {r.text[:300]}")
        return r.json()

    def search_all(self, base_query, lo, hi):
        """All repos for base_query with stars in [lo, hi], splitting the star
        range when a slice exceeds GitHub's 1000-result cap."""
        q = f"{base_query} stars:{lo}..{hi}"
        total = self.get(q, per_page=1)["total_count"]
        if total == 0:
            return []
        if total > MAX_RESULTS_PER_QUERY and lo < hi:
            mid = (lo + hi) // 2
            return self.search_all(base_query, lo, mid) + self.search_all(base_query, mid + 1, hi)

        items = []
        pages = min((total + 99) // 100, MAX_RESULTS_PER_QUERY // 100)
        for page in range(1, pages + 1):
            data = self.get(q, page=page)
            items.extend(data["items"])
            if len(data["items"]) < 100:
                break
        return items


def collect(queries, min_stars):
    """Run every query, merge duplicates, return repos sorted by stars."""
    client = GitHubClient(get_token())
    if "Authorization" not in client.session.headers:
        print("No GitHub token found: running unauthenticated (slower).", file=sys.stderr)

    repos = {}
    for query in queries:
        items = client.search_all(query, min_stars, STAR_CEILING)
        print(f"{len(items):5d} repos  <- {query}")
        for it in items:
            key = it["full_name"].lower()
            if key in repos:
                if query not in repos[key]["matched_queries"]:
                    repos[key]["matched_queries"].append(query)
            else:
                it["matched_queries"] = [query]
                repos[key] = it
    return sorted(repos.values(), key=lambda r: r["stargazers_count"], reverse=True)
