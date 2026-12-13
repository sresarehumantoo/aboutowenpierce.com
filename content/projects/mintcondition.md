---
title: "mintcondition"
description: "Short-lived, path-scoped Vault and OpenBao tokens for AI coding agents, minted on demand from a read-only identity, with the paths you list fenced off from every scope."
techStack: ["Python", "HashiCorp Vault", "OpenBao", "Terraform", "MCP"]
links: {}
featured: false
status: active
privateSource: true
completedAt: 2026-10-24
featuredImage: /images/covers/mintcondition.png
---
## What it is

mintcondition gives an AI coding agent a way to write secrets without ever holding a standing write credential; the read-only identity can only mint short-lived, scoped ones. The agent's everyday identity is read-only and can do exactly one extra thing: create tokens against a fixed family of `agent-*` token roles. Each minted token can write to one scope's paths for 20 minutes by default, then dies.

It has two parts: a Terraform module that turns a map of scopes and a list of protected paths into policies and token roles, and a zero-dependency Python client with a CLI and an MCP server, so agents can call it as a native tool. It runs on Vault Community and OpenBao, with no Enterprise features needed.

It grew out of [vault-scope](/projects/vault-scope/), the tool I wrote for my own lab and described in [Agents Get a Path, Not a Token](/blog/agents-get-a-path-not-a-token/). mintcondition is a hand-written port, with every deployment-specific default, scope name and secret path replaced by invented examples, and with the predecessor's known design debt fixed rather than carried over.

## Why it exists

An agent with a Vault token gets whatever that token can do. The usual answers are a root token, which can do everything, or a hand-scoped static token, which lives forever and sits on disk. HashiCorp's own MCP tutorial says to scope the token, but not how to issue scoped tokens on demand. mintcondition is that missing piece, packaged so someone else can apply the pattern to their own Vault or OpenBao rather than reading about mine.

## Usage

```sh
mintcondition doctor                         # check the parent identity first
mintcondition list                           # scopes you may mint
mintcondition mint example-app --path-only   # mint or reuse; prints a 0600 token file path
mintcondition request new-app                # prints the module input that adds a scope

export VAULT_TOKEN=$(cat "$(mintcondition mint example-app --path-only)")
vault kv put -mount=secret demo/hello greeting=hi
```

The MCP server exposes the same list, mint, request and doctor operations. Its tool descriptions steer agents away from falling back to an admin token, and `request` gives an agent that needs a missing scope something better to do than improvise.

## How it works

Vault normally requires a child token's policies to be a subset of its parent's. Token roles are the exception: a role's `allowed_policies` decides what a token created against it may carry. So the read-only parent holds a mint policy that allows token creation against the generated roles, and each role pins its policies to one scope's write policy plus a shared deny policy. The parent never holds write access itself.

Minted tokens are orphans, so they survive the parent being re-authenticated. They are also non-renewable, with an explicit maximum TTL: 20 minutes for write scopes and 30 for optional read scopes by default, set per scope in the module. Each token's display name is its role, so every write is attributable to a scope in the audit log.

## Key design decisions

- **The agent gets a path, not a token.** `mint` writes the token to a `0600` file and returns only the path; the CLI, the MCP server and error messages never echo the token. Only `mintcondition env`, meant for humans, prints the token itself. `mint --wrap-ttl` hands another process a single-use wrapping token instead.
- **A deny policy on every token.** It always denies `auth/*`, `sys/*` and `identity/*`, plus whatever paths you list, so a scope token can't mint more tokens or change auth methods, policies, mounts or identities.
- **Denies are specific or they lose.** A deny only wins against a grant that is no more specific than it, so a wildcard deny can lose to a scope's grant. Protected paths have to be listed exactly, and the module warns when a wildcard deny is outranked by a scope, though the warning is approximate and doesn't block the apply.
- **The policy is tested, not trusted.** A non-destructive ACL matrix applies the module to dev servers and asks the server what each scope token can reach, without reading or writing a secret. CI runs it against Vault 1.15 and 2.2, and OpenBao 2.0 and 2.7.
- **No accidental admin token.** The parent token comes only from the file named in `MINTCONDITION_PARENT_TOKEN_FILE`, never from `~/.vault-token` or the environment, and `doctor` fails on a root parent token.
- **Vault is the source of truth.** Scope descriptions are read back from the policies in Vault rather than shipped in a client-side manifest that can drift.

## Status

Pre-release (0.1.0.dev). The Terraform module and the client work, and the ACL matrix passes on both Vault and OpenBao. Nothing is published to PyPI or the Terraform Registry yet, and the source is private while it's pre-release.

It does not yet resist a compromised agent running as the same user as the parent token: such an agent can read the parent token and mint any scope without asking. The damage is still bounded by the scopes you defined and the deny list, not the whole server. Closing that gap is a planned milestone after the first release: a broker running as its own user holds the parent token, the agent asks it over a Unix socket, and sensitive scopes wait for a human to approve.
