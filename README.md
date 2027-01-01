<div align="center">

<a href="https://jliezed.github.io/agent-skills-radar/"><img src="docs/assets/logo.svg" width="96" height="96" alt=""></a>

# Agent Skills Radar

**Every Claude skill and AI agent skill on GitHub with 50+ stars, in one place:<br>what each one does, which agents it works with, and which ones are taking off.**

[![Daily update](https://img.shields.io/github/actions/workflow/status/Jliezed/agent-skills-radar/update.yml?label=daily%20update&logo=githubactions&logoColor=white&style=flat-square)](.github/workflows/update.yml)
[![Data: CSV](https://img.shields.io/badge/data-CSV-4b5bd6?style=flat-square)](data/)
[![No tracking](https://img.shields.io/badge/tracking-none-17803a?style=flat-square)](#-good-to-know)
[![Code: MIT](https://img.shields.io/badge/code-MIT-f5cf6b?style=flat-square)](LICENSE)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC_BY_4.0-f5cf6b?style=flat-square)](LICENSE-DATA)

<br>

[![Open the dashboard](https://img.shields.io/badge/📡_Open_the_dashboard-111936?style=for-the-badge)](https://jliezed.github.io/agent-skills-radar/)
&nbsp;
[![Get the data](https://img.shields.io/badge/📊_Get_the_data-4b5bd6?style=for-the-badge)](#-use-the-data)
&nbsp;
[![Add your skill](https://img.shields.io/badge/➕_Add_your_skill-f5cf6b?style=for-the-badge)](#-is-your-skill-missing)

<br>

[![The dashboard overview: every repository plotted by creation date and stars, with the trending, newest and most-starred repos below](docs/assets/dashboard.png)](https://jliezed.github.io/agent-skills-radar/)

</div>

Skills are spreading fast: thousands of repos for Claude Code, Codex, Gemini, Cursor and Copilot, most of them a few months old. GitHub search shows them one page at a time. This project collects all of them every day, sorts them, and tracks their stars, so you can see the whole field at once.

## 📈 Today's numbers

<sub>This section is rewritten every day by the update job.</sub>

<!-- live:start -->
<table><tr>
<td align="center" width="25%">📦<br><b><big>3,612</big></b><br><sub>repos with 50+ stars</sub></td>
<td align="center" width="25%">⭐<br><b><big>6.9M</big></b><br><sub>stars in total</sub></td>
<td align="center" width="25%">🤖<br><b><big>3,002</big></b><br><sub>target Claude</sub></td>
<td align="center" width="25%">🌱<br><b><big>217</big></b><br><sub>new in the last 30 days</sub></td>
</tr></table>

<sub>🕒 Updated January 1, 2027</sub>

### 🔥 Trending: most stars gained in the last 5 days

| | Repository | What it does | Gained | Stars |
|:-:|---|---|--:|--:|
| 🥇 | [**0x0funky/agent\-sprite\-forge**](https://github.com/0x0funky/agent-sprite-forge) | Agent skills that turn a request into 2D game art: characters, moves, maps, and now whole… | 📈 +7,554 | ⭐ 16.4K |
| 🥈 | [**morluto/rea**](https://github.com/morluto/rea) | Reverse engineer anything, Reimagine everything. RE anything from app behavior down to na… | 📈 +6,276 | ⭐ 518.9K |
| 🥉 | [**DeadInternetStudios/wet\-pixels**](https://github.com/DeadInternetStudios/wet-pixels) | Pixel art, solved. With dynamic lighting. An AI agent skill and Python toolkit for any ga… | 📈 +4,737 | ⭐ 4,737 |
| 4 | [**shinyobjectz/raea**](https://github.com/shinyobjectz/raea) | Render Anything Engine: tell your AI what to make. Videos, motion graphics, 3D and games… | 📈 +3,498 | ⭐ 10.1K |
| 5 | [**pbakaus/impeccable**](https://github.com/pbakaus/impeccable) | The design vocabulary for your coding agent. Steer with polish and bolder, review with cr… | 📈 +3,242 | ⭐ 134.9K |
| 6 | [**DietrichGebert/ponytail**](https://github.com/DietrichGebert/ponytail) | Makes your AI agent think like the laziest senior dev in the room. The best code is the c… | 📈 +2,995 | ⭐ 223.5K |
| 7 | [**heygen\-com/hyperframes**](https://github.com/heygen-com/hyperframes) | Open\-source AI video editor: edit your footage, create and remake any video with Claude C… | 📈 +2,955 | ⭐ 117.9K |
| 8 | [**Leonxlnx/cinetic**](https://github.com/Leonxlnx/cinetic) | Cinematic launch films and motion design from code, directed by your coding agent. | 📈 +2,852 | ⭐ 17.2K |
| 9 | [**fournarin/claymation**](https://github.com/fournarin/claymation) | Draw something and it comes alive in clay. A stop\-motion clay kit for three.js, with a sk… | 📈 +2,178 | ⭐ 2,228 |
| 10 | [**PopostAI/popost**](https://github.com/PopostAI/popost) | Remake viral videos and image posts with AI agents. Turn links from 10\+ platforms, includ… | 📈 +2,138 | ⭐ 14.2K |
<!-- live:end -->

<div align="center">

[![See all of them, with filters, on the dashboard](https://img.shields.io/badge/See_all_of_them,_with_filters,_on_the_dashboard_→-111936?style=for-the-badge)](https://jliezed.github.io/agent-skills-radar/)

</div>

## ✨ What you can do with the dashboard

- 🌌 **See the whole ecosystem at a glance.** Every repo is a dot, placed by when it was created and how many stars it has. Hover a dot to see it, click to open it.
- 🤖 **Filter by agent.** Click one to open the dashboard filtered on it:<br>[![Claude](https://img.shields.io/badge/Claude-d97757?style=flat-square&logo=claude&logoColor=white)](https://jliezed.github.io/agent-skills-radar/?agent=Claude) [![Codex / OpenAI](https://img.shields.io/badge/Codex_%2F_OpenAI-10a37f?style=flat-square)](https://jliezed.github.io/agent-skills-radar/?agent=Codex%20/%20OpenAI) [![Gemini](https://img.shields.io/badge/Gemini-4285f4?style=flat-square&logo=googlegemini&logoColor=white)](https://jliezed.github.io/agent-skills-radar/?agent=Gemini) [![Cursor](https://img.shields.io/badge/Cursor-222222?style=flat-square&logo=cursor&logoColor=white)](https://jliezed.github.io/agent-skills-radar/?agent=Cursor) [![GitHub Copilot](https://img.shields.io/badge/GitHub_Copilot-6e40c9?style=flat-square&logo=githubcopilot&logoColor=white)](https://jliezed.github.io/agent-skills-radar/?agent=GitHub%20Copilot) [![Windsurf](https://img.shields.io/badge/Windsurf-0b8a7a?style=flat-square&logo=windsurf&logoColor=white)](https://jliezed.github.io/agent-skills-radar/?agent=Windsurf) [![Cline / Roo](https://img.shields.io/badge/Cline_%2F_Roo-5d6483?style=flat-square)](https://jliezed.github.io/agent-skills-radar/?agent=Cline%20/%20Roo) [![OpenCode](https://img.shields.io/badge/OpenCode-5d6483?style=flat-square)](https://jliezed.github.io/agent-skills-radar/?agent=OpenCode)
- 🗂️ **Filter by what it does:** coding, frontend and design, documents, data, marketing, research, security, DevOps, agent tooling, productivity, and curated collections.
- 🔥 **Spot what's rising.** Trending ranks repos by stars gained over 7 or 30 days, as a count or as a percentage, so a fast-growing new skill isn't buried under the giants.
- 🌱 **Find new skills** created in the last 30 days.
- 🔗 **Share a view.** Filters are saved in the URL, so a link to "Security skills for Claude" stays that view.

## 📊 Use the data

Everything behind the dashboard is in this repo as CSV, refreshed daily. Use it for your own analysis, charts or research: it's under [CC BY 4.0](LICENSE-DATA), so just credit this project.

| File | What it holds |
|------|---------------|
| 📄 [`data/repos.csv`](data/repos.csv) | One row per repo: kind (`skill`, `about` or `product`), number of skill files, stars, stars gained over 7 and 30 days, forks, agents, category, language, topics, dates, license. Lists are separated by `; `. |
| 🚫 [`data/excluded.csv`](data/excluded.csv) | Repos the search found that aren't skills, so you can see what was left out. |
| 📅 [`data/star_history/`](data/star_history/) | The star count of every repo for every day (`date, repo, stars`), one file per month. |

```python
import glob, pandas as pd

repos = pd.read_csv("data/repos.csv")
history = pd.concat(pd.read_csv(f, parse_dates=["date"]) for f in sorted(glob.glob("data/star_history/*.csv")))
```

The star history starts on December 27, 2026 and grows by one day every day.

## 🙋 Is your skill missing?

A repo is listed when it has **at least 50 stars** and matches one of these searches:

- the GitHub topics `claude-skills`, `claude-skill`, `claude-code-skills` or `agent-skills`
- the words "claude skill", "claude skills", or "agent skills" together with "claude", in its name, description or topics

> [!TIP]
> The easiest way in is to add the `agent-skills` or `claude-skills` topic to your repo (on your repo page, click ⚙️ next to *About*). It shows up after the next daily update.

A topic alone isn't enough, though: the list also checks what the repo contains and what it says about itself, so apps that only tag the topic stay out. A repo is listed as:

| | Kind | When |
|:-:|---|---|
| 🧩 | **Skill** | It has a Claude plugin manifest (`.claude-plugin/plugin.json` or `marketplace.json`). Or it has a `SKILL.md`, and its name or description talks about skills or agents. |
| 📚 | **About skills** | No skill files, but its name or description is about skills: lists, specs, guides, skill managers. |
| 📦 | **Product with a skill** | It has a `SKILL.md` outside hidden folders, but no plugin manifest, and is mainly something else (a container platform, a CLI). Hidden on the dashboard unless you tick *Include products*, and left out of the numbers above. |

Anything else is left out: for example an app that keeps a few skills in `.agents/` for its own contributors. Left-out repos are listed in [`data/excluded.csv`](data/excluded.csv). If yours is there by mistake, say what your skill does in the repo description, or open a pull request adding it to [`data/overrides.csv`](data/overrides.csv).

Agents are tagged from the repo's name, description and topics, so mention the agents your skill supports there.

## ⚙️ How it works

A GitHub Action runs once a day:

1. 🔎 **Search.** [`github_search.py`](github_search.py) runs the searches above through the GitHub API. GitHub returns at most 1,000 results per search, so larger searches are split by star range until nothing is cut off.
2. 🧩 **Check.** [`skill_check.py`](skill_check.py) reads each repo's file tree to see whether it really holds skills (see the kinds above), and leaves out the ones that don't. Trees are cached in `data/skill_check.json` and read again only when a repo changes, at most every 14 days.
3. 🏷️ **Sort.** [`classify.py`](classify.py) tags the agents each repo targets and gives it one category. Categories come from keyword rules by default. If an `ANTHROPIC_API_KEY` secret is set, Claude sorts new repos instead (only repos it hasn't seen before, and only from a fixed list of categories).
4. 📝 **Record.** [`build.py`](build.py) adds today's star counts to the history, works out the 7- and 30-day gains, writes the CSVs and the dashboard data, and updates the numbers in this README.
5. 🚀 **Publish.** The job commits the new data, and GitHub Pages serves the dashboard from [`docs/`](docs/): plain HTML and JavaScript, no build step, no tracking.

## 🤝 Contributing

- **Is a repo missing or wrongly left out?** See [Is your skill missing?](#-is-your-skill-missing), then open an issue, or a pull request adding a row to [`data/overrides.csv`](data/overrides.csv) (`repo,kind,note`).
- **Have a better rule?** The listing rules are in [`skill_check.py`](skill_check.py), the agent and category rules in [`classify.py`](classify.py). Add a test in [`tests/`](tests/) for the case you fix.

<details>
<summary><b>💻 Run it on your machine</b></summary>

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env                      # optional: a GitHub token for faster searches
.venv/bin/python build.py --classifier rules
.venv/bin/python -m unittest discover -s tests
python3 -m http.server -d docs 8000       # then open http://localhost:8000
```

Without a GitHub token, the search runs slower but works. If you're logged in with `gh auth login`, that token is used.

</details>

## 💡 Good to know

> [!IMPORTANT]
> Being listed here is not a review or an endorsement: read a skill before you install it.

- Star counts and descriptions come from GitHub and are written by each repo's authors.
- Keyword categories are approximate, especially for descriptions that aren't in English.
- The dashboard loads one font from Google Fonts; nothing else is sent anywhere.

## 📜 License

The code is under the [MIT License](LICENSE). The data (the CSV files in `data/` and `docs/data/repos.json`) is under [CC BY 4.0](LICENSE-DATA): reuse it freely, including commercially, as long as you credit this project, for example:

> Data from [Agent Skills Radar](https://github.com/Jliezed/agent-skills-radar), licensed under CC BY 4.0.

This covers the project's own work (the selection, kinds, categories, agent tags and star history). Each repository's name, description and topics belong to its authors.

<div align="center">

<sub>Made with ⭐ for the agent skills community · <a href="https://jliezed.github.io/agent-skills-radar/">Open the dashboard</a> · <a href="#agent-skills-on-github">Back to top ↑</a></sub>

</div>
