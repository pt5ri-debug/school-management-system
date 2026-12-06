# LAN Configuration

## 1. Current readiness

**LAN readiness: NOT READY for real school use.**

The application can bind to a private LAN address, but Phase 0 has no authentication or
authorization. The safe default is loopback-only. Do not expose the application to school users or
real school data until Task 004 is implemented and verified.

## 2. Default: local-only

`.env`:

```dotenv
HOST=127.0.0.1
PORT=3000
ALLOW_UNAUTHENTICATED_LAN=false
```

`npm run dev` and `npm run start` use the same launcher and refuse a non-loopback bind unless the
override is true.

## 3. Isolated pre-authentication test only

If a developer must test LAN connectivity before authentication exists, use a trusted, isolated
private network and explicitly acknowledge the risk:

```dotenv
HOST=0.0.0.0
PORT=3000
ALLOW_UNAUTHENTICATED_LAN=true
```

Then, from an Administrator PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\configure-lan-firewall.ps1 -AllowUnauthenticated
```

The helper creates one inbound TCP rule for the configured port, **Private profile only**, with
`RemoteAddress LocalSubnet`. It does not create a public rule. Remove it with:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\configure-lan-firewall.ps1 -Remove
```

Revert `HOST` to `127.0.0.1` and set `ALLOW_UNAUTHENTICATED_LAN=false` immediately after testing.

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
Invoke-WebRequest http://127.0.0.1:3000/api/health/ready
```

On a second private-LAN computer:

```powershell
Test-NetConnection <laptop-private-ip> -Port 3000
Invoke-WebRequest http://<laptop-private-ip>:3000/api/health/ready
```

Then verify that a public interface cannot reach the port and that no router forwarding exists.

## 7. Test status

Physical LAN connectivity, Windows Firewall behavior, and multi-client browser testing are
**NOT TESTED** in the OpenHands Cloud environment. The exact local procedure above must be executed
on the target Windows 11 laptop before any LAN deployment.
