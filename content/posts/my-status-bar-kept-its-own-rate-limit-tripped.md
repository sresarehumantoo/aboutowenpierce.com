---
title: "My Status Bar Kept Its Own Rate Limit Tripped"
excerpt: "I put my Claude usage in the tmux status bar, and when the API answered with a 429, the bar kept itself rate limited. Most of the fixes came down to one thing: a status bar command starts from scratch on every redraw, so whatever it has to remember needs to be on disk."
publishedAt: 2026-12-30
categories: ["Go", "Reliability", "Claude Code"]
project: claude-usage
featuredImage: /images/covers/my-status-bar-kept-its-own-rate-limit-tripped.png
draft: false
---
[claude-usage](https://github.com/sresarehumantoo/claude-usage) is a small Go tool that puts my Claude subscription limits in the tmux status bar: how much of the 5-hour and weekly limits I've used, and when the session resets. It asks the endpoint behind Claude Code's `/usage` command and prints one short line.

The first version had a cache, and while requests were succeeding, that was enough. Then the API answered with a 429, the HTTP status for too many requests, and the tool kept asking. The status bar was keeping its own rate limit tripped.

## The cache only remembered successes

tmux gets this part of the status bar, called a segment, by running a command and showing what it prints. It runs the command again on every redraw, and mine redraws every five seconds. The first release, v0.1.0, saved each response to a file and reused it for 60 seconds. With one client (one terminal attached to tmux), a working API saw about one request a minute.

A failed request saved nothing. The cached response stayed as old as it was, so the next redraw found it out of date and tried again five seconds later. As long as the API kept answering 429, one client sent it 12 requests a minute instead of one. The tool was at its most aggressive exactly when it had been told to slow down.

A long-running program could keep the time of the next attempt in a variable. A status bar command can't, because every redraw is a new process that knows nothing about the one before it, except what that one left on disk.

So v0.1.1, released the same day, writes failures down as well. A small file next to the cache records the error and the earliest time to try again. The wait is the cache lifetime, or longer if the server asked for that with a `Retry-After` header. The old numbers still show, with a trailing `?` to say they're old.

## One command, several processes

That helped, but the `?` was still there almost all the time. Part of the reason is that tmux runs a status command separately for each attached client. With three clients attached to a tmux 3.6 server, the command runs three times per redraw interval.

Each client redraws on its own timer. The timers can line up, for example after a config reload that sets `status-interval` (the time between redraws), and then all three commands run within a few milliseconds.

When several clients redrew together, an expired cache meant several requests in the same second. If those failed, the clients all waited the same 60 seconds and then tried again together.

v0.2.0 changed three things:

- **A file lock around the fetch.** The first process to get the lock makes the request. The others wait, then read the cache again before doing anything.
- **A growing wait.** Each failure in a row doubles the wait, up to 30 minutes.
- **A longer cache lifetime.** Five minutes instead of 60 seconds. The countdown to the reset is worked out on every redraw, so only the percentages can lag.

The second look at the cache is what makes the lock useful. Without it, the processes would take turns sending the same request. It comes right after a process gets the lock:

```go
unlock, err := f.lock(ctx)
if err == nil {
	defer unlock()
	// Another process may have fetched while this one waited for the lock.
	cached, cachedAt, cacheErr = f.readCache()
	if cacheErr == nil && fresh(cached, cachedAt, maxAge) {
		return Snapshot{Body: cached, FetchedAt: cachedAt}, nil
	}
	// ...
}
```

## What that did to the request count

To put numbers on it, the fetch code of each release was run against a fake API that always answers 429 without a `Retry-After`. This is a simulation of one hour on a fake clock, not a measurement of the real API. The status bar redraws every five seconds, all clients redraw at the same moment, and each release uses its default cache lifetime. Requests per hour:

| Release | 1 client | 3 clients |
| --- | --- | --- |
| v0.1.0 | 720 | 2,160 |
| v0.1.1 | 56 | 168 |
| v0.2.0 to v0.4.1 | 4 | 4 |

The v0.1.1 count for one client is 56 and not 60 because a retry has to wait for the next redraw. With three clients that redraw at different moments, v0.1.1 does better than 168, because the first failure on record holds the others back.

## The same bug, when the file can't be written

All of that waiting depends on a file, so it stops working when the file can't be written. In the same simulation with a read-only cache directory, v0.1.1, v0.2.0 and v0.3.0 were all back to 2,160 requests an hour with three clients. The failure couldn't be recorded, so every redraw started from nothing again. A full disk leaves the tool in the same spot.

v0.4.0 turned the order around. Before a status bar run calls the API, it writes the failure record back to disk, to prove that it can. If that doesn't work, it doesn't make the request, and only shows what's already cached:

```go
// Writing the record back shows that the outcome can be recorded too, which
// is what keeps the next run from loading the token and fetching again.
if maxAge > 0 {
	if err := f.writeFailure(fl); err != nil {
		return nil, unthrottled(err, "make "+filepath.Dir(f.CacheFile)+" writable or free up disk space")
	}
}
```

With the read-only directory, that brings the count to zero. A plain `claude-usage` in a terminal still calls the API, since it runs once and not on every redraw.

A time stored on disk can also be wrong. If the system clock was set back by a day after a failure, "try again at 14:30" was suddenly a day away. v0.2.0 and v0.3.0 shortened such a wait to an hour from now, but every run started that hour again, so in practice the wait lasted until the clock caught up. Now, if the stored time is further ahead than the tool would ever set, the wait is treated as over.

## Too patient after a network drop

After all that, the segment could be too careful. Every failed request went through the same growing wait, including the ones where no answer came back at all. If the network was down for a while, the wait climbed to 30 minutes. Once the network was back, the segment could go on showing old numbers for up to that long.

A 429 is the server asking for fewer requests. A connection that never got through isn't, and there's little to protect by waiting half an hour. Since v0.4.1, a request that gets no response is tried again after a minute. Rate limits and other error responses still get the growing wait.

The same release fixed a smaller case of trusting the cache too long. When a limit reset, its old percentage no longer meant anything, so the segment showed `5h ?` until the cache expired. Now a reset counts as a reason to fetch.

## Takeaways

- **Cache failures as well as answers.** If only success is remembered, a failing API gets more traffic than a working one.
- **Count processes, not commands.** One line in `tmux.conf` was several callers, often at the same moment.
- **If you can't record the result, don't make the call.** A throttle that depends on a file has to do something sensible without the file.
- **Ask why it failed before deciding how long to wait.** "Slow down" and "no answer" need different waits.

None of this is specific to tmux. A shell prompt, a cron job or any other short command that calls an API on a schedule has the same problem: it starts from scratch every time, and it will only hold back if something on disk tells it to.

The code is [on GitHub](https://github.com/sresarehumantoo/claude-usage), and the [project page](/projects/claude-usage/) covers what the tool does and how to set it up.
