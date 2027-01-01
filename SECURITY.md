# Security Policy

## Supported Versions

Only the latest major release receives security fixes and updates.

| Version | Supported |
| ------- | --------- |
| `2.0.x` (latest) | :white_check_mark: |
| `1.0.x` | :x: |

## Reporting a Vulnerability

If you discover a security vulnerability (such as command injection, path traversal, arbitrary file read/write, or token exposure), **please do not open a public GitHub Issue**.

Instead, report it privately via:

- **GitHub Private Vulnerability Reporting:** Open the **Security** tab in `The-Flynners/Wolfie-SpotiDown` and click **Report a vulnerability**.

Please include:

1. A clear description of the vulnerability and its potential impact.
2. Steps to reproduce or a minimal proof of concept.
3. Affected version, Node.js version, and operating system (Linux / Windows / Termux).

## Scope & Architecture Notes

- **Wolfie-SpotiDown** invokes `yt-dlp` and `FFmpeg` as external system binaries via Node.js `execFile` with strict argument arrays (no shell string interpolation).
- Temporary downloaded files are stored locally inside `./temp/` and automatically purged after expiration (10 minutes).
- Vulnerabilities originating inside `yt-dlp` or `FFmpeg` themselves should be reported to their respective upstream maintainers.
