"""Tests for the rules that decide what is listed and how it is shown. Run: python -m unittest discover -s tests"""

import re
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import build
from classify import GENERIC_AGENT, rules_category, tag_agents
from skill_check import kind_of, load_overrides


def repo(name, description="", topics=(), **extra):
    owner_repo = name.split("/")
    return {"full_name": name, "name": owner_repo[1], "description": description, "topics": list(topics), **extra}


def scan(public=0, hidden=0, plugin=False, truncated=False):
    return {"public": public, "hidden": hidden, "plugin": plugin, "truncated": truncated}


class KindOf(unittest.TestCase):
    def test_app_with_contributor_skills_is_excluded(self):
        r = repo("reactive-resume/reactive-resume", "A one-of-a-kind resume builder", ["agent-skills"])
        self.assertEqual(kind_of(r, scan(hidden=2)), "excluded")

    def test_hidden_skills_count_when_the_repo_says_so(self):
        r = repo("utkusen/sast-skills", "Collection of agent skills to find vulnerabilities")
        self.assertEqual(kind_of(r, scan(hidden=32)), "skill")

    def test_published_skill(self):
        self.assertEqual(kind_of(repo("anthropics/skills", "Public repository for Agent Skills"), scan(public=20)), "skill")

    def test_plugin_manifest_is_a_skill_whatever_the_description(self):
        r = repo("morluto/rea", "Reverse engineer anything, Reimagine everything.")
        self.assertEqual(kind_of(r, scan(hidden=8, plugin=True)), "skill")
        self.assertEqual(kind_of(repo("a/b", "A game engine"), scan(plugin=True)), "skill")

    def test_product_that_ships_a_skill(self):
        r = repo("kubesphere/kubesphere", "The container platform tailored for Kubernetes")
        self.assertEqual(kind_of(r, scan(public=32)), "product")

    def test_list_without_skill_files(self):
        r = repo("travisvn/awesome-claude-skills", "A curated list of awesome Claude Skills")
        self.assertEqual(kind_of(r, scan()), "about")

    def test_non_english_skill_text(self):
        self.assertEqual(kind_of(repo("a/b", "全格式影视编剧技能"), scan()), "about")

    def test_unrelated_repo_is_excluded(self):
        self.assertEqual(kind_of(repo("alibaba/zvec", "A lightweight in-process vector database"), scan()), "excluded")

    def test_topics_are_ignored(self):
        r = repo("x/db", "A vector database", ["claude-skills", "agent-skills"])
        self.assertEqual(kind_of(r, scan()), "excluded")

    def test_never_dropped_on_missing_data(self):
        r = repo("x/db", "A vector database")
        self.assertNotEqual(kind_of(r, None), "excluded")
        self.assertNotEqual(kind_of(r, {"error": 409}), "excluded")
        self.assertNotEqual(kind_of(r, scan(truncated=True)), "excluded")


class Overrides(unittest.TestCase):
    def write(self, text):
        path = Path(tempfile.mkdtemp()) / "overrides.csv"
        path.write_text(text, encoding="utf-8")
        return path

    def test_reads_rows_and_skips_comments(self):
        path = self.write("repo,kind,note\n# a comment\nOwner/Repo,about,why\n")
        self.assertEqual(load_overrides(path), {"owner/repo": "about"})

    def test_rejects_unknown_kind(self):
        with self.assertRaises(ValueError):
            load_overrides(self.write("repo,kind,note\nowner/repo,awesome,\n"))


class SafeText(unittest.TestCase):
    def test_markdown_cell_cannot_inject_links_or_html(self):
        out = build.md_text("[click](http://evil) <img src=x> | col")
        self.assertIsNone(re.search(r"(?<!\\)[\[\]()<>|]", out), out)  # every special character escaped

    def test_markdown_cell_has_no_bare_links(self):
        for text in ("Join us: https://discord.gg/abc", "See www.example.com today", "Mail me@example.com",
                     "ftp://files.example.org/x", "_https://x.com", "_www.x.com", "https:a@b.co//x.com",
                     "HTTPS://X.COM", "*www.x.com*", "a@b@c.com"):
            out = build.md_text(text)
            self.assertIsNone(re.search(r"://|www\.|@\w", out), out)
        self.assertEqual(build.md_text("RE anything. Discord: https://discord.gg/reatools"), "RE anything. Discord")

    def test_markdown_cell_has_no_live_html_entities(self):
        for text in ("me&commat;example.com", "&commat;user", "https&colon;//x.com", "www&period;x.com"):
            out = build.md_text(text)
            self.assertIsNone(re.search(r"(?<!\\)&", out), out)  # every & escaped, so no entity is decoded

    def test_markdown_cell_is_truncated(self):
        self.assertEqual(build.md_text("abcdefghij", 5), "abcd…")

    def test_csv_cell_cannot_start_a_formula(self):
        for bad in ("=HYPERLINK(1)", "+1", "-1+2", "@SUM(A1)"):
            self.assertEqual(build.csv_text(bad), "'" + bad)
        self.assertEqual(build.csv_text("A normal\ndescription"), "A normal description")


class Tagging(unittest.TestCase):
    def test_agents(self):
        self.assertEqual(tag_agents(repo("a/claude-codex-pack", "Skills for Gemini")), ["Claude", "Codex / OpenAI", "Gemini"])
        self.assertEqual(tag_agents(repo("a/b", "skills")), [GENERIC_AGENT])

    def test_awesome_lists_are_collections(self):
        self.assertEqual(rules_category(repo("a/awesome-skills", "Security testing")), "Collections & lists")


class Gains(unittest.TestCase):
    def test_gain_against_the_snapshot_and_for_new_repos(self):
        today = date(2026, 12, 27)
        history = {date(2026, 12, 20): {"a/old": 100}}
        repos = [{"full_name": "a/old", "stargazers_count": 150, "created_at": "2025-01-01T00:00:00Z"},
                 {"full_name": "a/new", "stargazers_count": 80, "created_at": "2026-12-24T00:00:00Z"},
                 {"full_name": "a/missed", "stargazers_count": 60, "created_at": "2025-06-01T00:00:00Z"}]
        baselines = build.add_gains(repos, history, today)
        self.assertEqual(baselines["7d"], {"date": "2026-12-20", "days": 7})
        self.assertEqual([r["gain_7d"] for r in repos], [50, 80, None])

    def readme_after(self, gains, days):
        path = Path(tempfile.mkdtemp()) / "README.md"
        path.write_text("top\n<!-- live:start -->\n<!-- live:end -->\nbottom\n", encoding="utf-8")
        repos = [{"full_name": f"a/r{i}", "html_url": f"https://github.com/a/r{i}", "description": "", "kind": "skill",
                  "stargazers_count": 100, "created_at": "2025-01-01", "agents": ["Claude"], "gain_7d": g}
                 for i, g in enumerate(gains)]
        old, build.README = build.README, path
        try:
            build.update_readme(repos, {"7d": {"date": "2026-12-27", "days": days}}, date(2026, 12, 28), 50)
        finally:
            build.README = old
        return path.read_text(encoding="utf-8")

    def test_readme_trending_after_one_day(self):
        text = self.readme_after([5, 0, -2], days=1)
        self.assertIn("most stars gained in the last day\n", text)
        self.assertIn("a/r0", text)
        self.assertNotIn("a/r2", text)  # losing stars is not trending

    def test_readme_falls_back_when_nothing_gained(self):
        self.assertIn("Most starred", self.readme_after([0, None], days=1))

    def test_compact_numbers(self):
        self.assertEqual([build.compact(n) for n in (999, 12_345, 2_000_000)], ["999", "12.3K", "2M"])


if __name__ == "__main__":
    unittest.main()
