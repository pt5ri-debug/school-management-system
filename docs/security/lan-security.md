# LAN Security and HTTPS Guidance

## Current deployment assumption

The school laptop is the system of record. Clients use a browser over a private school LAN. The
default bind is `127.0.0.1`; an operator explicitly sets `HOST=0.0.0.0` or the laptop's private IPv4
address to serve LAN clients.

Authentication is required for protected routes. LAN exposure is still a security decision, not a
deployment default.

## HTTP versus HTTPS

The application does not terminate TLS itself. On plain HTTP:

- passwords, session cookies, CSRF tokens, and school data travel unencrypted on the LAN;
- anyone who can capture traffic on that network can read or replay credentials;
- `SameSite` and `HttpOnly` cookies reduce browser-side attacks but do not encrypt the wire.

Use HTTPS before treating the LAN as untrusted. A reverse proxy or TLS terminator is **not** included
in Task 007. If HTTPS is added, set:

```env
APP_ORIGIN=https://school.example.internal
SESSION_COOKIE_SECURE=true
```

Do not set `SESSION_COOKIE_SECURE=true` while serving plain HTTP; browsers will not send the session
cookie.

## Network controls

- Bind to the private LAN address, not a public interface.
- Use a Windows Defender Firewall inbound rule for TCP `PORT`, `Private` profile, `LocalSubnet` only.
- Do not create a public inbound rule and do not port-forward the application port on the router.
- Use a trusted school VLAN; guest Wi-Fi must not reach the laptop.
- Keep the database, uploads, backups, and `.env` readable only by the Windows account that runs the
  application.
- Do not expose the application to the internet.

The helper `scripts/windows/configure-lan-firewall.ps1 -AllowAuthenticated` creates the private
LocalSubnet rule. It requires explicit acknowledgement and still prints the HTTP warning.

## `APP_ORIGIN`

`APP_ORIGIN` is optional. When set, unsafe requests with an `Origin` header must match it exactly.
For LAN access set it to the URL clients actually use, for example:

```env
APP_ORIGIN=http://192.168.1.20:3000
```

A mismatch returns 403 `invalid_origin`. This is an additional CSRF defense, not a replacement for
TLS.

## What is not claimed

- No HTTPS/TLS termination is implemented.
- No VPN, zero-trust network, or client certificate authentication is implemented.
- No offline-first operation or client-side data cache is implemented.
- LAN deployment is not cloud deployment and does not synchronize with a cloud copy.
