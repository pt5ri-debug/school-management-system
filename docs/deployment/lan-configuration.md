# LAN Configuration

## 1. Current readiness

**LAN authentication: implemented. Physical Windows/LAN validation: not performed in this
environment.**

The application can bind to a private LAN address. Protected routes require authentication and
permission checks. The safe default is loopback-only. Plain HTTP is not transport-encrypted; use a
trusted private network or an approved HTTPS terminator.

## 2. Default: local-only

`.env`:

```dotenv
HOST=127.0.0.1
PORT=3000
```

`npm run dev` and `npm run start` use the same launcher. To serve a trusted LAN, set `HOST=0.0.0.0`
or the laptop's private IPv4 address. `ALLOW_UNAUTHENTICATED_LAN` is deprecated and has no effect.

## 3. Trusted LAN configuration

```dotenv
HOST=0.0.0.0
PORT=3000
APP_ORIGIN=http://192.168.1.20:3000
SESSION_COOKIE_SECURE=false
```

Set `APP_ORIGIN` to the exact URL clients use. Do not set `SESSION_COOKIE_SECURE=true` on plain
HTTP. For HTTPS, set it to true and use the HTTPS URL.

Then, from an Administrator PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\configure-lan-firewall.ps1 -AllowAuthenticated
```

The helper creates one inbound TCP rule for the configured port, **Private profile only**, with
`RemoteAddress LocalSubnet`. It does not create a public rule. Remove it with:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\configure-lan-firewall.ps1 -Remove
```

Revert `HOST` to `127.0.0.1` when LAN access is no longer required.

## 4. Find the laptop address

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object IPAddress, InterfaceAlias
```

Use the school's private address, for example `http://192.168.1.20:3000`. Do not port-forward the
application on the router and do not expose it to the public internet.

## 5. Required Windows Firewall posture

- Inbound rule only for the application TCP port.
- `Profile = Private`.
- `RemoteAddress = LocalSubnet`.
- No Public-profile rule.
- No DMZ, UPnP, or router port forwarding.
- Guest Wi-Fi should not reach the laptop.

The helper enforces the profile and subnet. It is not run by the start script.

## 6. Verification procedure

On the laptop:

```powershell
Invoke-WebRequest http://127.0.0.1:3000/api/health # liveness; /api/health/ready requires an authenticated monitoring session
```

On a second private-LAN computer:

```powershell
Test-NetConnection <laptop-private-ip> -Port 3000
Invoke-WebRequest http://<laptop-private-ip>:3000/api/health # liveness; readiness requires an authenticated monitoring session
```

Then verify that a public interface cannot reach the port and that no router forwarding exists.

## 7. Test status

Physical LAN connectivity, Windows Firewall behavior, and multi-client browser testing are
**NOT TESTED** in the OpenHands Cloud environment. The exact local procedure above must be executed
on the target Windows 11 laptop before any LAN deployment.
