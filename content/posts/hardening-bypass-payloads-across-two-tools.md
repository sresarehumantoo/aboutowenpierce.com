---
title: "Hardening Bypass Payloads Across Two Tools"
excerpt: "Recent work on bypass-clm and wsmancer converged on the same problem: making CLM, AMSI and ETW bypasses survive modern defenses. One tool patches from a binary on disk, the other delivers payloads remotely over PSRP, and the hardening challenges were different for each."
publishedAt: 2026-12-20
categories: ["Security", "Offensive Tooling"]
project: wsmancer
featuredImage: /images/covers/hardening-bypass-payloads-across-two-tools.png
draft: false
---

A CLM bypass that works in your lab gets flagged in production because the payload itself is what Defender sees. The patch bytes, the function names, the string literals that locate the target: all of it is signature fodder if it ships in recognizable form. I ran into this from two directions at once.

[bypass-clm](https://github.com/sresarehumantoo/bypass-clm) is a standalone binary that patches the lockdown policy in-process memory. [wsmancer](https://github.com/sresarehumantoo/wsmancer) is a WinRM shell that delivers the same kind of patch remotely as a PowerShell payload over PSRP. Both got hardening work this month, and the problems they ran into were different enough to be worth writing up together.

## Where they started

bypass-clm is a modernized fork of [calebstewart/bypass-clm](https://github.com/calebstewart/bypass-clm). The original was a .NET Framework 4.7.2 tool that used `ConsoleShell.Start` to open a PowerShell session that bypassed CLM. That API is gone in modern PowerShell, so in November I ported it to .NET 10 with the `InitialSessionState.CreateDefault2()` hosting API. While I was in there I added AMSI and ETW patches, since a CLM bypass alone is only a third of the story: Defender's AMSI scanner and ETW tracing will still flag what you run after the lockdown drops.

wsmancer already had a `bypass-clm` command that delivered a CLM patch over WinRM, plus a `bypass-4msi` command for AMSI. Those were working, but the payloads had raw patch bytes in plaintext, the AMSI technique had a gap that careful defenders could catch, and GPO-pushed logging survived the in-process patches.

## bypass-clm: from one patch to a full evasion suite

The .NET 10 variant now patches three functions before opening the runspace:

1. `EtwEventWrite` in ntdll gets `xor eax,eax; ret`, suppressing ETW tracing.
2. `GetSystemLockdownPolicy` in System.Management.Automation gets `sub eax,eax; ret` after the method is JIT-compiled, forcing `SystemEnforcementMode.None`.
3. `AmsiScanBuffer` gets a stub that writes `AMSI_RESULT_CLEAN` through the result pointer and returns `S_OK`.

After the patches, reflection disables ScriptBlock Logging, Module Logging and Transcription by clearing the relevant flags on the cached group policy settings. The session opens in Full Language Mode with no logging sending data anywhere.

A `finally` block restores original bytes of all three patches when the session exits. That means even a crash or a runspace failure leaves memory clean on inspection, which matters for post-engagement forensics.

### XOR obfuscation

Every sensitive string in the binary (DLL names, export names, type names) and every patch byte array is XOR-encoded at compile time and decoded at runtime. This keeps static signatures out of the binary without needing an external obfuscation tool. It's not novel, but it's the right level of effort for a tool that's rebuilt per engagement anyway.

### Four build modes

The build system now produces four variants from one codebase:

| Mode | Size | What it is |
|---|---|---|
| `standard` | 123 MB | Self-contained exe, all patches, drop and run |
| `slim` | 123 MB | Self-contained, no patches, relies on AppLocker-allowed paths |
| `lite` | 230 KB | Framework-dependent, all patches, needs .NET 10 on target |
| `dll` | 8 KB | Class library for injection into an existing .NET 10+ host |

The size gap between `standard` and `lite` matters on slow links or when exfiltration bandwidth is constrained. 230 KB moves over a tunnel that would choke on 123 MB. The `dll` variant is for cases where you already have code execution in a .NET process and just need the runspace and patches.

### The .NET Framework 4.x fallback

Not every target has .NET 10. The second variant compiles on-target with `csc.exe` from the .NET Framework that's already there, needs no SDK install and no internet access, and creates a Windows PowerShell 5.1 runspace. It runs from an AppLocker-allowed path (`C:\Windows\Tasks` and similar) and opens a minimal runspace via `CreateDefault2()` rather than patching memory. That's a weaker position, but it works on systems where the modern variant can't run.

### WDAC detection

On systems with Windows Defender Application Control enforcing code integrity, `VirtualProtect` on code pages is blocked outright. The tool probes for this at startup and falls back to running without memory patches. The runspace and logging disables still work; you just don't get CLM/AMSI/ETW suppression. That's better than crashing with an access violation.

## wsmancer: hardening remote payloads

wsmancer's bypasses face a different problem. bypass-clm patches its own process from compiled code. wsmancer delivers PowerShell scripts over WinRM, which means the payload text itself is what Defender and logging infrastructure see. The hardening had to happen at the payload generation layer.

### A better AMSI patch

The old `bypass-4msi` payload wrote a stub into `AmsiScanBuffer` that returned `E_INVALIDARG`. That works, but defenders checking AMSI's return code can distinguish it from a legitimate scan result. The new payload writes `AMSI_RESULT_CLEAN` through the result pointer and returns `S_OK`, which is what a successful scan that finds nothing looks like. Both stubs are 12 bytes, so the `VirtualProtect` region size stays the same.

### CLM patch bytes obfuscated

The `bypass-clm` command's payload had the `sub eax,eax; ret` bytes as a bare literal. Now they go through the same `obfuscateByteArray` function that the AMSI patch uses: the bytes are XOR-encoded with a random key at generation time and decoded in the delivered script. Each invocation produces different ciphertext.

### GPO logging cache

`bypass-4msi` suppressed logging by patching the runtime flags, but Group Policy Object settings cache separately. If GPO pushed ModuleLogging, ScriptBlockLogging or Transcription, the cached values survived the in-process patches. `bypass-4msi` now also zeroes the `cachedGroupPolicySettings` entries for all three, closing the gap.

### Obfuscation fixes

Two bugs in the obfuscation layer: `randomCase` was biased toward uppercase (it picked a random case but only when the coin flip went one way), and `randomIdent` could produce identifiers starting with a digit, which aren't valid PowerShell variable names. Both fixed, and `VirtualProtect` is now string-obfuscated in both bypass templates instead of passed as a bare literal.

## Other wsmancer work in flight

The bypass hardening was the last commit, but December also brought several feature branches that aren't merged yet.

The one I'm most interested in is Kerberos password auth (`--kerberos`). Until now, Kerberos in wsmancer required an existing ccache or kirbi file, which meant you needed another tool to get the ticket first. Password-based auth does the AS-REQ itself, which matters in engagements where you've cracked or sprayed a password and want to authenticate without touching the target's ticket cache. The branch also fixed a goroutine leak in the Kerberos sealing layer and a silent KDC fallback that was swallowing errors instead of telling you the realm was wrong.

The other branches are `loaddll` (in-memory DLL module loading), `--configuration-name` for JEA endpoint support, and `runps` for one-shot script execution without an interactive session.

## The shared pattern

Both tools ended up solving the same underlying problem: a bypass that works isn't enough if the payload itself gets flagged on the way in. bypass-clm handles that at the binary level with compile-time XOR encoding. wsmancer handles it at the script level with per-invocation randomization. The techniques are different because the delivery mechanisms are different, but the lesson is the same: test your payloads against a live Defender instance with current signatures, not just against CLM enforcement in an unmonitored lab. The hardening work this month came from exactly that, running the tools against a Windows Server 2025 box with Defender active and watching what got caught.

The code is on GitHub: [bypass-clm](https://github.com/sresarehumantoo/bypass-clm) and [wsmancer](https://github.com/sresarehumantoo/wsmancer). Both are for authorized security testing only.
