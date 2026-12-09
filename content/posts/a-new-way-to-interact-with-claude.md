---
title: "A New Way to Interact With Claude"
excerpt: "I gave Claude Code a home of its own: an always-on VM in my homelab that runs Remote Control sessions I can start from a terminal, pick up from my phone, and hand back to my laptop. Here's what it does, how it's built, and where I drew the security lines."
publishedAt: 2026-12-09
categories: ["AI Agents", "Homelab", "Claude Code"]
project: homelab-as-code
featuredImage: /images/covers/a-new-way-to-interact-with-claude.png
draft: false
---
For most of this year, working with Claude Code meant sitting at a terminal. I'd start a session on my desktop, give it a task, and then either watch it or walk away and hope it didn't stop to ask me something ten minutes in. If I closed the laptop, the session went with it. If I had an idea on my phone, I had to wait until I was back at a keyboard.

So I built rcbox: a small VM in my homelab whose only job is to be the place Claude lives. Sessions there keep running with nothing attached, I can pick any of them up from the Claude app on my phone or from claude.ai in a browser, and I can move a session between my workstation and the box when I get up from my desk.

## The idea: sessions that don't belong to a terminal

The piece that makes this possible is Claude Code's Remote Control. Run `claude remote-control` in a folder and Claude Code becomes a server for that folder: sessions it starts show up in the Claude app and on claude.ai/code, and you can drive them from any device signed into the same account. The code, the tools, and the shell all stay on the machine running the server. The phone is just a window.

On its own, that still ties the server to whatever terminal launched it. rcbox makes it permanent. Each folder I want to serve, which I call a workspace, runs as a systemd user unit, and the unit runs Claude inside its own tmux server. tmux is there mainly because the first time a workspace starts, Claude asks whether to enable Remote Control and whether to trust the folder, and those prompts need a real terminal to answer. After that, nobody needs to attach. If Claude exits for any reason, systemd starts it again 30 seconds later.

There are two workspaces today. One, `primary`, serves my synced `~/projects` directory, where every repo I work on lives, and a session there can pick whichever repo the task is about. The other, `secondary`, is a scratch folder for work that doesn't belong in a repo yet, like the first draft of this post.

## Starting and joining sessions from anywhere

From the phone, it's just the Claude app. Open it, pick the workspace, type a task. That covers more than I expected: kicking off a refactor while I'm out, asking for a review of a merge request from bed, or answering the one question a long-running session got stuck on.

From a terminal, there was a gap. Claude Code has no client that attaches to a Remote Control server from another machine, and sessions started from the phone can't be attached to in a terminal at all. So rcbox has a small CLI that wraps the parts Claude Code does support:

```bash
rcbox new secondary fix-dns "look at the zone file"   # start a background session
rcbox ls                                              # every session, every account
rcbox attach fix-dns                                  # open it here; Ctrl+Z leaves it running
rcbox logs fix-dns
rcbox stop fix-dns
```

`new` starts a Claude Code background session with Remote Control turned on, in a workspace and under that workspace's account (more on accounts below). The session is attachable from my terminal and listed in the Claude app under the same name, so I can start something at my desk, leave, and keep going from my phone without any handoff step. `new` also takes a folder inside a workspace, like `rcbox new primary/homenet-dns fix-dns`. That matters because `primary` serves every repo at once, and Claude trusts each folder separately.

The CLI runs on my workstation and calls its counterpart on rcbox over SSH with a terminal attached, so login URLs, trust prompts, and attached sessions all come to the terminal I'm sitting at. It also renews its own SSH certificate before connecting, which I'll come back to.

## One box that keeps the projects in step

rcbox is also the hub for my project sync. My laptop and desktop each run a sync tool against it, so there is one copy of `~/projects` that both workstations converge on, at the same path on every machine. When a Claude session on rcbox changes a repo, that change comes back to my desk the next time I sync.

The sync is conservative on purpose. A project changed on both sides since the last sync is skipped whole and flagged, never merged or overwritten. Per-machine files, like each checkout's `.git/config`, its hooks, and Claude's local settings, never sync at all. The catch is that any git command counts as a change, even `git status`, so a repo I touch on both sides between syncs gets skipped until I settle it. Anything I'd want to review before trusting goes through git anyway: the agent pushes a branch, and I pull it.

## Moving a session between machines

Sometimes the session I want on my phone is one I started with plain `claude` on my workstation, not through rcbox, and it has an hour of context in it. Starting over would waste that.

```bash
rcbox send <session-id>     # workstation to rcbox, resumed in the background
rcbox fetch fix-dns         # rcbox to workstation, then claude --resume
```

A Claude Code session is a transcript file on disk, keyed by the directory it ran in. `send` waits until that transcript has been quiet for 30 seconds (two processes writing one transcript lose messages), syncs my projects, copies the transcript over, and resumes it on rcbox as a background session with Remote Control on. It may come up under a new session ID there. `fetch` stops the session on rcbox, brings the transcript back, and prints the `claude --resume` command to run locally.

This only works because every machine has the same `~/projects` path: a transcript that says it ran in `~/projects/homenet-dns` means the same folder everywhere. That's also why only sessions that ran under `~/projects` can move. This is assembled from documented pieces rather than a supported feature. The transcript format can change between versions, and things like `--add-dir` or extra MCP configs aren't part of the transcript, so they don't travel. It has still saved me more context than anything else in this setup.

## More than one account

Each workspace runs under a single claude.ai login, and rcbox can hold several. The CLI handles the bookkeeping:

```bash
rcbox accounts        # which accounts exist, whether they're logged in, what they serve
rcbox login pro       # prints a URL; open it on any device and paste the code back
rcbox trust secondary # answer the Enable and Trust prompts for a workspace
```

Workspaces pick their account in the Ansible config, and a small script swaps which account serves which workspace. Two limits, though. Every account runs as the same Unix user, so the accounts separate billing, not secrets. And rotating accounts to get around usage limits is against the subscription terms, so I don't.

## A controller, not just a chat window

What makes rcbox sessions useful, not just convenient, is that the box is also a controller for the rest of my homelab. Sessions there can plan and apply Terraform, run Ansible against most of the fleet (hosts that only accept their own root keys stay out of reach on purpose), open and merge merge requests, and build and test code in most of the languages I use. That reach is why the next section exists. Here's what's on the box:

- **Secrets, read-only by default.** The box holds a standing Vault identity that can read, and can mint short-lived tokens for a fixed list of write scopes, but can't write anything itself. When a session needs to write, it uses vault-scope, a small tool I wrote that mints a short-lived token for one write scope, and the token never has to enter the agent's context: the agent gets a file path. I wrote that up in [Agents get a path, not a token](/blog/agents-get-a-path-not-a-token/).
- **SSH certificates that expire in an hour.** The fleet SSH key on rcbox is useless on its own. A timer re-signs it through Vault with a one-hour certificate, and the CLI renews it on my workstation the same way. For hosts behind Teleport (the access proxy in front of part of my fleet), the box has its own Machine ID bot identity, Teleport's version of a service account, that renews itself.
- **Git, scoped to the homelab.** The box has a token for my homelab's GitLab group and a GitHub login that commits under my noreply address. My admin token never touches it.
- **Toolchains.** Go, Rust, Node, Terraform and the Go linters are pinned with checksums in the Ansible role, so a rebuild gets the same versions.
- **Rootless Docker** for anything that needs system libraries or a sandbox (the system daemon is disabled, since access to it is as good as root), with a standing rule that nothing mounts the home directory, the Claude config, or the SSH keys into a container.
- **My dotfiles**, so sessions there follow the same global instructions, settings, and hooks as sessions on my laptop.

## Where I drew the lines

Anyone who can drive a Remote Control session on one of the box's accounts has everything above. That makes the claude.ai login part of my security perimeter, so every account on the box needs strong two-factor authentication. Beyond that, I designed it assuming a session will eventually do something I didn't intend.

The user Claude runs as has no sudo, by design. Every converge strips it of any supplementary groups and rewrites its authorized SSH keys, so nothing a session adds survives, and the tools that mint its credentials are owned by root, so a session can't swap them out. Being a controller does mean the box can log into other machines as a privileged user. So SSH on rcbox refuses that user for any connection that starts on rcbox itself: the fleet certificate alone doesn't get a session root on the box it lives on.

Agents install tools into the home directory with `mise`, `cargo install`, `npm -g`, `uv tool`, or a container. If something genuinely needs a system package, it goes into the Ansible role on a branch, I merge it, and a CI job applies it. Sessions are told never to converge the box from the box. That's a rule rather than a wall. It lives in a system-wide CLAUDE.md, the instructions file Claude Code loads into every session, which every account reads and no session can edit. What actually holds is the permissions underneath.

Nothing on the box may quietly bill to an API account. The converge fails if an API key, auth token, gateway URL, cloud provider switch, or key helper is set in the agent user's shell profiles, Claude settings, systemd units or user environment.

Claude Code itself is installed at a pinned version with the auto-updater off. Upgrading means bumping one variable and converging, which restarts every workspace and ends the live sessions, so it happens at a time I choose.

## The path to my desktop I didn't know about

While writing up how rcbox might eventually run tests on my desktop, I found it already could, by accident. The box's Teleport bot shared a role with my other automation, and that role allowed a privileged login on every node, my desktop included. A compromised claude.ai account could have reached my desktop.

The bot has its own role now, limited to the management servers and explicitly denied the workstations, and I verified the desktop refuses it. That closes the direct path, but it isn't a hard boundary yet, because rcbox still helps administer Teleport itself, so a session there could in principle change the roles.

The lesson I keep relearning: write down the blast radius, then go check it, because the deployed roles never quite match the design in my head.

## Keeping it boring to run

The box is built the same way as the rest of the lab: Terraform for the VM, Ansible for everything inside it, and a manually triggered CI job that applies the Ansible. Everything worth keeping lives on a separate data disk: the synced projects, Claude's logins and trust answers, transcripts, credentials, and Docker images. The root disk only holds what a converge recreates, both are in the nightly backup, and Terraform refuses to replace the VM because that would take the data disk with it. If the disk ever goes missing, the VM still boots and is reachable for repair, with the agent's services simply down. Patching runs with automatic reboots off, because a reboot ends every session, and I get an alert when one is owed.

## What's next

Right now, rcbox is meant to reach the servers and not my workstations. That's the right default, but it leaves a few gaps I want to close without giving that up:

- Faster sync back: a timer on each workstation that pulls from rcbox every few minutes, with a push notification naming any project it had to skip. The workstation pulls; rcbox never gets a way in.
- Previewing web work from my phone: a dev server on rcbox, published through Teleport's app access so I can open it in a phone browser behind my normal login.
- Tests on real hardware: a separate unprivileged user on the desktop, reachable only through Teleport with recorded sessions, for running tests and reading logs. Anything that needs my actual desktop session would wait for me to approve it.

## Looking back

The surprise was how much of the value came from a small amount of glue. Remote Control already existed; I mostly gave it somewhere permanent to run and a way to move work in and out of it. What changed is how I work. Claude is no longer something I sit in front of. It's something I hand work to, check on from wherever I am, and pull back to my desk when I want to look closely.

If you have a spare VM and a Claude subscription, the core of this is small: `claude remote-control` in a folder, a systemd unit to keep it running, and some real thought about what that folder's sessions can reach. The rest of rcbox is about making sure the answer to that last question is one I'm comfortable with.
