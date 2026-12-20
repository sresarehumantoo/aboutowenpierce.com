---
title: "bypass-clm"
description: "Bypass PowerShell Constrained Language Mode on Windows: a .NET 10 binary that patches CLM, AMSI and ETW in-process, plus a .NET Framework 4.x variant that compiles on-target with csc.exe."
techStack: ["C#", ".NET 10", "PowerShell"]
links: {"github": "https://github.com/sresarehumantoo/bypass-clm"}
featured: false
status: active
completedAt: 2026-11-16
featuredImage: /images/covers/bypass-clm.png
draft: false
---
## What it is

bypass-clm is a tool for bypassing PowerShell Constrained Language Mode on Windows, intended for penetration testing, red teaming and lab work. It patches the lockdown policy in-process memory, giving the operator a full-language interactive PowerShell session without needing an AppLocker-allowed path.

Modernized fork of [calebstewart/bypass-clm](https://github.com/calebstewart/bypass-clm). The original used `ConsoleShell.Start`, which is gone in modern PowerShell. This fork ports to the PowerShell 7.6 hosting API and adds AMSI, ETW and logging suppression.

## Two variants

The modern variant is a .NET 10 self-contained binary. It patches three functions in memory before opening the runspace: `GetSystemLockdownPolicy` (CLM bypass), `AmsiScanBuffer` (AMSI bypass) and `EtwEventWrite` (ETW suppression). It also disables ScriptBlock Logging, Module Logging and Transcription. All sensitive strings and patch bytes are XOR-encoded at compile time.

The .NET Framework 4.x variant compiles on-target with `csc.exe` from the existing framework installation. No SDK, no internet, no binary transfer. It runs from an AppLocker-allowed path and opens a minimal Windows PowerShell 5.1 runspace via `CreateDefault2()` rather than patching memory.

## Build modes

| Mode | Size | Description |
|---|---|---|
| `standard` | 123 MB | Self-contained exe with all patches |
| `slim` | 123 MB | Self-contained, no patches, relies on allowed paths |
| `lite` | 230 KB | Framework-dependent exe with patches |
| `dll` | 8 KB | Class library for injection into a .NET 10+ host |

All modes build locally or cross-compile via Docker (`./build.sh --docker`).

## Key design decisions

- **Clean teardown.** A `finally` block restores original bytes of all patched functions when the session exits, leaving memory clean on inspection.
- **WDAC detection.** On systems with code integrity enforcement, `VirtualProtect` on code pages is blocked. The tool detects this at startup and falls back to running without memory patches rather than crashing.
- **Compile-time obfuscation.** XOR encoding of all patch arrays and sensitive strings, decoded at runtime. No external obfuscation tooling needed.

## Status

Tested on Windows Server 2025 and Windows 11 25H2 with current Defender signatures. The .NET Framework variant is tested against Windows Server 2016 and 2019. Build verified on Linux, macOS and Docker.

**Authorized use only.** Use it against systems you own or have explicit permission to test.
