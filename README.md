# kulum: how full are my disks?

kulum reports the free space on every mounted drive, fullest first, and marks the ones that are running low. It is one Node 20+ file with no packages, for Linux and macOS.

```console
$ node freespace.mjs
  SIZE   USED   FREE  USE%  MOUNT
  228G   215G    13G   95%  /  <-- low
  228G   215G    13G   95%  /System/Volumes/VM  <-- low
  228G   215G    13G   95%  /System/Volumes/Preboot  <-- low
  228G   215G    13G   95%  /System/Volumes/Update  <-- low
  228G   215G    13G   95%  /System/Volumes/Data  <-- low
  500M    19M   481M    4%  /System/Volumes/xarts
  500M    19M   481M    4%  /System/Volumes/iSCPreboot
  500M    19M   481M    4%  /System/Volumes/Hardware
```

That is a real Mac, and it shows something worth knowing: APFS volumes in one container share their space, so the same figures repeat. It is one nearly full disk, not five.

| Argument | Meaning |
|---|---|
| `PATH ...` | report only the filesystems holding these paths |
| `--warn N` | mark at N percent used or more (default 90) |
| `-a`, `--all` | include pseudo and zero-sized filesystems |
| `--json` | byte counts, device, type and the `low` flag |

## Alerting

The exit status is the interface for scripts. `0` means nothing is at the threshold, `1` means at least one row is, and `2` means an error, including a path you named that could not be read. A nightly job can be as small as:

```sh
node freespace.mjs --warn 85 / /var || echo "check disk space"
```

Naming paths keeps the check quiet about volumes you cannot act on, such as read-only images.

```console
$ node freespace.mjs /no/such
  SIZE   USED   FREE  USE%  MOUNT
freespace: /no/such: ENOENT
```

## Where the numbers come from

Mounts are read from `/proc/mounts` on Linux and from the `mount` command elsewhere; sizes come from the `statfs` call. FREE is the space available to an ordinary user, so blocks reserved for root are excluded from it. USE% is used divided by used plus available, rounded up, which is how `df` computes it. For that reason USED plus FREE can be less than SIZE.

Sizes are binary: 1K is 1024 bytes.

## Caveats

Inode exhaustion is not reported, so a disk can refuse new files while showing free space here. A hung network mount can block the program, because the underlying call has no timeout; in that case list the local paths you care about instead. Windows has no mount list in this tool, though explicit paths are accepted there.

## Feeding a monitor

With `--json` each entry carries `mount`, `device`, `type`, `size`, `used`, `free`, `percent` and `low`, with sizes as plain byte counts, so no unit parsing is needed. For paths you name yourself, `device` and `type` are shown as `-`, because the program asks only about the path and does not look up the mount table. Raising `--warn` to 100 limits the flag to completely full filesystems.

## Reading the output by eye

Rows are ordered by percentage used, so the one to worry about is at the top. Check the FREE column as well as the percentage: 95% of a very large volume may still be plenty of room, while 80% of a tiny boot partition can be nearly nothing.
