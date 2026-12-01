---
title: "Home Automation on a Network That Can't Reach the Internet"
excerpt: "I set up Home Assistant and Zigbee2MQTT on a VLAN with no default internet access, all through Ansible and Terraform. The bulbs were the easy part. The gotchas were a VRRP sync group, a registry that rotates its DNS answer, a missing USB-serial driver, and a settings dialog I couldn't reach."
publishedAt: 2026-11-27
categories: ["Homelab", "Home Automation", "Networking"]
project: homelab-as-code
featuredImage: /images/covers/home-automation-on-a-network-that-cant-reach-the-internet.png
draft: false
---
I bought a SONOFF Zigbee USB stick (an EFR32MG24 coordinator) and a pack of Sengled bulbs for the basement, and the first thing I did was plug the stick into the wrong computer.

The wrong computer was the small bare-metal box I think of as my homelab's recovery plane. It runs the services I need in order to fix everything else: authentication, secrets, and the VPN overlay. It's the one machine I want to be boring, and I'd plugged a radio for light bulbs into it.

Home automation doesn't belong there, and I talked myself out of it before writing any config. The blast radius is wrong: a smart bulb integration has no business sharing a kernel with my secrets store. The update cadence is wrong too. Home Assistant ships a release every month and the integrations churn constantly, while I want the recovery box updated on a schedule I choose. And Zigbee coordinators and IoT gear want to sit on a network I don't trust, which would mean giving the recovery box a leg on that network. Any one of those would have been enough.

So the stick moved to a hypervisor, and the hypervisor passes it through to a dedicated VM.

## The shape of it

The VM gets the stick through a Proxmox resource mapping rather than a raw host USB address. A mapping gives the device a cluster-level name that the VM config refers to, so the VM definition says what it wants instead of where the host happens to have put it.

The VM lives on a new VLAN for home automation, and that VLAN has no default route to the internet. Only the controller VM may reach anything outside, and even then only three things: Ubuntu's package mirrors, the container registry its images come from (GitHub's, ghcr.io), and Cloudflare's tunnel edge for remote access, which I'll get to. Anything else that ends up on that VLAN, coordinators included, gets nothing. If some future device wants to phone home, it can file a ticket.

Inside the VM, Home Assistant and Zigbee2MQTT run under Docker Compose, with Mosquitto from the Ubuntu packages as the MQTT broker between them. Mosquitto listens on loopback only, since nothing off the box has a reason to talk MQTT. nginx sits in front of Home Assistant and terminates TLS with the internal Let's Encrypt wildcard, which my existing cert hub pushes out to it the same way it does for every other internal service.

Everything went in as code: Terraform for the VM and passthrough, Ansible for the guest, the router, and the firewall, and one merge request per repo, converged in a deliberate order. That order turned out to matter more than usual.

## Adding a VLAN to a router pair that moves as one

My edge is a VRRP pair, and every VRRP group on it belongs to one sync group. That's intentional. The sync group means every gateway address moves together, and the router that holds the gateways is also the one that brings up the WAN NIC (I wrote about that in [WAN failover without moving the cable](/blog/wan-failover-without-moving-the-cable/)). One master owns everything.

My usual safe habit for router changes is to converge the standby first, check it, then do the master. For this change that would have been a mistake.

A new VLAN means a new VRRP group. If the standby gets it first, it starts listening for adverts for a group the master hasn't heard of yet. It hears none, so it decides it should be master for that group. Because the group is in the sync group, the whole sync group follows it, and the standby promotes every gateway and runs the WAN takeover. Meanwhile the master is still master of everything it already had. That's split brain on every gateway, plus two routers fighting over the WAN, all from adding one VLAN.

So this one change went master first. The master picks up the new group and starts advertising it. When the standby converges afterward, it hears adverts for every group it knows about and stays in backup. I still watched VRRP state on both routers while the standby converged.

## The registry that rotates its address

The firewall allows the controller VM out to a short list of destinations, and I first wrote the container registry as a domain group: the router resolves the hostname periodically and fills an address set with the result.

Image pulls failed. The rule never matched, even though the hostname resolved and the router's address set wasn't empty.

The registry answers DNS with a single address, and the address rotates between queries. The router resolved it and got one address. The VM resolved it a few seconds later and got a different one. The two almost never agreed, so the domain group was technically correct and never useful. I replaced it with the address blocks GitHub publishes for its services. That's a wider allow than I wanted, but it's a list GitHub maintains, and it matches what clients actually connect to.

## The stick that passed through and didn't show up

With the VM up, the USB device was visibly attached to the guest. Zigbee2MQTT still couldn't find a serial port, because there wasn't one.

The stick talks through a CP210x USB-to-serial bridge, and the kernel in the Ubuntu cloud image I build VMs from doesn't include that driver. It's a trimmed kernel for virtual machines, and VMs don't usually have USB-serial adapters, so the passthrough worked perfectly and the device just sat there with no driver bound to it. Once the guest had `linux-modules-extra` installed for its kernel, the serial device appeared and Zigbee2MQTT started. That's in the Ansible role now, so a rebuild won't make me rediscover it.

## A settings dialog behind a proxy it doesn't trust

Home Assistant has to be told to trust the reverse proxy in front of it. Otherwise it sees requests coming from nginx with forwarded headers, refuses them, and you get an error page instead of a login screen.

For years that was a few lines of YAML. In 2026.8 Home Assistant moved its HTTP settings out of YAML and into the UI, and changes go through a safety flow: the new setting is pending, and you have five minutes to confirm it in the UI or it reverts. That's a sensible guard against locking yourself out. It also has a chicken-and-egg problem for me. The setting I needed to change was the one that lets me reach the UI, and until HA trusts the proxy, there is no UI to confirm it from.

I didn't want to open a side door just to click one button. The fix was to stop Home Assistant, write the trusted proxy setting directly into the JSON file under its `.storage` directory where it keeps the HTTP config, and start it again. The stop matters: edit that file under a running Home Assistant and you're racing it for the last write.

## The VPN that took the long way home

I added a VPN subnet route for the controller so I could reach Home Assistant away from home. That part worked right away. The side effect was that my laptop, and any phone running the VPN client, now preferred the VPN route even when sitting at home on the same network. Traffic that I expected from the admin LAN showed up at the controller from the VPN router's address instead.

Nothing was broken, but the firewall rules on the new VLAN were written for where I thought traffic came from. They had to account for the VPN router as a source too, scoped as narrowly as the direct path. It's not the kind of thing you find by reading the rules, because the rules were right for the network I had in my head.

## Remote access for everyone else

The VPN route is fine for me, but I wasn't going to put a VPN client on everyone's phone in the house just so they could turn off a light while they're out. So the household's phones come in through a Cloudflare Tunnel instead. The connector runs on the controller VM and only dials out, on a single port, which is the third outbound rule on the VLAN. Nothing on my side listens for connections from the internet.

A public hostname pointing at Home Assistant's login page is exactly what I didn't want, so Cloudflare refuses any request that doesn't present a valid client certificate before it ever reaches the tunnel. Each person has their own certificate, imported into the Home Assistant app, so a lost phone means revoking one certificate rather than rotating anything shared. One catch: my zone's bot and challenge rules blocked the app, which can't solve a challenge, so requests that already passed the certificate check skip those rules.

## Apple Home across VLANs

Apple Home finds the Home Assistant HomeKit bridge over mDNS, and mDNS doesn't cross VLAN boundaries. The router has an mDNS repeater, but I didn't want a general one shuttling every announcement from the IoT side onto the trusted LAN. So it's limited to the HomeKit service type, and it only runs on whichever router is currently VRRP master. Two repeaters on a VRRP pair would mean duplicate announcements at best, so it follows VRRP state like everything else.

## Firmware before the first pairing

Before pairing any bulbs I updated the coordinator firmware from EmberZNet 7.4.5 to 8.2.2. Doing it after pairing works too, but if something goes wrong, an empty network is much easier to throw away.

The VM can't download arbitrary tools, and I didn't want to add another allowed destination just for a one-time flash. It turns out the flasher tool Home Assistant uses for its own Zigbee hardware already ships inside the Home Assistant container image. I copied the firmware image over from my laptop, stopped Zigbee2MQTT, ran the flasher from the HA container against the stick, and started Zigbee2MQTT again. The network kept its identity across the update, which was the part I'd been nervous about.

The network keys went into Vault right after, using a narrowly scoped, short-lived token rather than an admin token (the same pattern from [Agents get a path, not a token](/blog/agents-get-a-path-not-a-token/)). Losing those keys means re-pairing every device by hand.

## Lights

Eight Sengled bulbs paired without drama. They're grouped by room, with one more group for the whole basement, and they show up in Apple Home through the HomeKit bridge.

One thing I didn't know when I bought them: Sengled bulbs don't act as Zigbee routers. In most Zigbee networks, mains-powered devices relay traffic for each other and the mesh grows as you add things. These don't, so every bulb talks straight to the stick, and the stick's placement matters a lot more than I'd planned for. A smart plug that acts as a router is next on the list, mostly to cover the far end of the basement.

For the household, the main app is the Home Assistant app rather than Apple Home. Apple Home wants a HomePod or Apple TV as a home hub before it will share a home with other people or work away from the house, and I don't have one. The HA app covers both through the tunnel, and the HomeKit bridge stays for anyone who would rather use Apple Home on their own phone.

## Looking back

The part I'm happiest with is the network. A VLAN where the default is no internet, plus an explicit allow for the one VM that needs updates, made every later decision easier. When the registry rule didn't match, the failure was a timeout I could see, not a device quietly talking to something I didn't know about.

The lesson I'm keeping is to assume less about ordering. I've converged the standby first so many times that it's muscle memory, and here it would have caused a real outage. A sync group changes which side is safe to touch first, and that's worth checking before any change that adds a VRRP group.
