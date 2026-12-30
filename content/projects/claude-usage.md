---
title: "claude-usage"
description: "Claude subscription limits in the terminal, the tmux status bar, a shell prompt or Claude Code's own status line: how much of the 5-hour and weekly limits is used, and when they reset."
techStack: ["Go", "tmux", "Bash", "Claude Code"]
links: {"github": "https://github.com/sresarehumantoo/claude-usage"}
featured: false
status: active
license: MIT
completedAt: 2026-12-08
featuredImage: /images/covers/claude-usage.png
---
## What it is

claude-usage shows how much of a Claude subscription's limits is used: the 5-hour session limit, the weekly limit and any per-model weekly limits. It prints bars in a terminal, and a one-line version for the tmux status bar, a shell prompt or Claude Code's own status line. It's a single Go binary for Linux, macOS and Windows, plus a tmux plugin.

Example output in a narrow terminal, with made-up numbers (a wider one adds the reset dates):

```
Session (5h)  █████│███░░░░░░░  58.4%  resets in 3h12m
Weekly        █████░░░│░░░░░░░  34.2%  resets in 3d3h
Weekly Fable  ██░░░░░░│░░░░░░░  12.5%  resets in 3d3h
Extra usage   off
```

The `│` marks how much of that limit's window has passed. A bar filled past its mark means that limit is being used faster than its window is passing. Here that's true of the session limit, but not of the weekly ones. In the status bar, the same data is one line:

```
5h 58% 3h12m · wk 34%
```

The numbers come from the endpoint behind Claude Code's `/usage` command, read with the login Claude Code already has. It isn't a documented public API, so it can change without notice. API key logins have no plan limits, so there is nothing to show for them.

## Install

Install it with Go 1.26 or newer, or download a prebuilt binary from the [releases page](https://github.com/sresarehumantoo/claude-usage/releases).

```sh
go install github.com/sresarehumantoo/claude-usage@latest
claude-usage
```

To add it to the tmux status bar (tmux 3.0a or newer), put the `#{claude_usage}` placeholder where you want it and load the plugin with TPM, the tmux plugin manager:

```sh
set -g status-right '#{claude_usage}%R'
set -g @plugin 'sresarehumantoo/claude-usage'
```

For Claude Code's status line, in `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "claude-usage --statusline"
  }
}
```

`claude-usage --line` prints the same kind of line for a shell prompt such as Starship, or for bars like waybar and polybar (set `NO_COLOR=1` for bars that don't read ANSI colors). The [README](https://github.com/sresarehumantoo/claude-usage#readme) covers every flag and plugin option.

## How it works

The tmux segment (its part of the status bar) only shows while the active pane is running Claude Code. tmux starts a new `claude-usage` process each time it redraws the segment, and does so separately for each client, meaning each terminal attached to tmux. The processes share one cached response on disk. While the API is answering, they call it at most once every five minutes by default, and once more when a limit resets.

`--line` and `--statusline` never wait for the network. They print what the cache holds, and if that is out of date they start one background refresh for the next call. Claude Code passes the session and weekly limits to its status line command, so `--statusline` uses those first and only reads the cache for what's missing.

The segment can also follow Claude Code to another machine. Over SSH, tmux only sees `ssh` in the pane and can't tell what is running on the other end. So a small shell wrapper marks the pane with the host, and a command you choose fetches the usage from there. The same mechanism can show a different Claude account in each pane.

## Key design decisions

- **It never refreshes the login.** Refreshing would rotate the refresh token (replace it with a new one) and log Claude Code out. If the token has expired, claude-usage says so, and starting `claude` once fixes it.
- **Old numbers are marked.** When a fetch fails, the last response is still shown for up to a day, with a trailing `?` in the one-line output. A limit that has reset since the last fetch shows `?` instead of its old percentage. For scripts, `--no-stale` makes a run fail instead of printing cached data.
- **Failures are remembered too.** A failed request is written next to the cache, so the next redraw waits instead of retrying. The first version didn't do this, which is [a post of its own](/blog/my-status-bar-kept-its-own-rate-limit-tripped/).
- **The token goes to one place.** It's sent only to the Anthropic API, and redirects are refused so it can't follow one elsewhere. On disk, the cache holds the response, and the failure record next to it identifies the token only by a short hash.
- **The cache directory has to be private.** On Linux and macOS, claude-usage refuses a cache directory that belongs to another user or that others can write to. On every platform, it refuses one that is a symlink.
- **API text is untrusted.** The model names come from an undocumented API, and tmux gives sequences like `#[...]` a special meaning in a status line. So in the tmux segment, model names are cut down to lowercase letters, digits and dashes. Control characters are stripped from every label the tool prints.

## Status

Current release: v0.4.1. CI runs the Go tests on Linux, macOS and Windows, and tests the tmux plugin against a private tmux server on Linux and macOS. The plugin needs a Unix shell, so on Windows it runs under WSL. Release archives carry a GitHub build provenance attestation, a signed record of how they were built.

If you use `--line` or `--statusline` on a machine you share with other users, run v0.4.0 or newer. Before that, the background refresh ran in the shared temporary directory, where another user could place files that some setups would load.
