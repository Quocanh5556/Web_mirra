# Deploy Runbook — Learn Chinese (Next.js) on Windows VPS

> **Target stack**: Windows Server 2022 → WSL2 → Ubuntu 22.04 → Docker Engine → Next.js 16  
> **Last updated**: 2026-02-16

---

## Placeholder Reference

| Placeholder | Example / Your Value |
|---|---|
| `<MY_USER>/<MY_REPO>` | your GitHub `user/repo` |
| `<MY_DOMAIN>` | `learn-chinese.example.com` (leave blank if none) |
| `<VPS_IP>` | `160.250.247.146` |
| `<OPENAI_API_KEY>` | `sk-proj-...` |
| `<DEEPGRAM_API_KEY>` | `5393d10...` |

**Replace every `<…>` placeholder before executing the commands.**

---

## Part 1 — Enable WSL2 on Windows Server

> All commands in this section run in **PowerShell (Run as Administrator)**.

### 1.1 Enable required Windows features

```powershell
# Enable WSL feature
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart

# Enable Virtual Machine Platform (required for WSL2)
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
```

### 1.2 Reboot

```powershell
Restart-Computer -Force
```

After reboot, open **PowerShell (Admin)** again.

### 1.3 Set WSL2 as the default version

```powershell
wsl --set-default-version 2
```

### 1.4 Update the WSL kernel (if prompted)

```powershell
wsl --update
```

### 1.5 Install Ubuntu 22.04

```powershell
wsl --install -d Ubuntu-22.04
```

> **Fallback** — If the Microsoft Store is unavailable (common on Server Core), download the appx manually:
>
> ```powershell
> # Download Ubuntu 22.04 appx bundle
> Invoke-WebRequest -Uri "https://aka.ms/wslubuntu2204" -OutFile "$env:TEMP\Ubuntu2204.appx" -UseBasicParsing
>
> # Install it
> Add-AppxPackage "$env:TEMP\Ubuntu2204.appx"
>
> # Launch to finish setup (creates your UNIX user)
> ubuntu2204.exe
> ```

On first launch you will be asked to create a UNIX username and password. Do so, then continue.

### 1.6 Verify WSL2 is active

```powershell
wsl -l -v
```

Expected output:

```
  NAME              STATE           VERSION
* Ubuntu-22.04      Running         2
```

If `VERSION` shows `1`, convert it:

```powershell
wsl --set-version Ubuntu-22.04 2
```

---

## Part 2 — Configure Ubuntu (WSL) + Install Docker

> All commands in this section run **inside Ubuntu WSL**.  
> Open it with: `wsl -d Ubuntu-22.04` from PowerShell, or launch the Ubuntu shortcut.

### 2.1 Enable systemd

```bash
sudo tee /etc/wsl.conf > /dev/null <<'EOF'
[boot]
systemd=true

[automount]
enabled=true
options="metadata"
EOF
```

Now **restart WSL** from PowerShell (Admin):

```powershell
wsl --shutdown
```

Re-enter Ubuntu:

```powershell
wsl -d Ubuntu-22.04
```

Verify systemd is PID 1:

```bash
ps -p 1 -o comm=
# Expected output: systemd
```

### 2.2 Install Docker Engine + docker compose plugin

```bash
# Update package list
sudo apt-get update && sudo apt-get upgrade -y

# Install prerequisites
sudo apt-get install -y ca-certificates curl gnupg lsb-release

# Add Docker's official GPG key
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

# Add the Docker repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker Engine + docker compose plugin
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

### 2.3 Enable and start Docker

```bash
sudo systemctl enable docker
sudo systemctl start docker
```

### 2.4 Add your user to the docker group (avoids `sudo` for docker commands)

```bash
sudo usermod -aG docker $USER
# Apply group change without logging out:
newgrp docker
```

### 2.5 Verify Docker

```bash
docker ps
# Should show an empty container list with column headers

docker compose version
# Expected: Docker Compose version v2.x.x
```

---

## Part 3 — Deploy the App

### 3.1 Clone the repository

```bash
sudo mkdir -p /opt/web_learn_chinese
sudo chown $USER:$USER /opt/web_learn_chinese
git clone https://github.com/<MY_USER>/<MY_REPO>.git /opt/web_learn_chinese
cd /opt/web_learn_chinese
```

### 3.2 Create the Dockerfile

```bash
cat > Dockerfile <<'DOCKERFILE'
# ── Stage 1: Dependencies ──────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ── Stage 2: Build ─────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ── Stage 3: Production ────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

# Install runtime dependencies: ffmpeg, python3, pip, yt-dlp
RUN apk add --no-cache \
      ffmpeg \
      python3 \
      py3-pip \
    && pip3 install --no-cache-dir --break-system-packages yt-dlp

# Copy built app
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.mjs ./next.config.mjs

# Ensure data directory exists
RUN mkdir -p /app/data

# Non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
RUN chown -R appuser:appgroup /app
USER appuser

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]
DOCKERFILE
```

### 3.3 Create `.dockerignore`

```bash
cat > .dockerignore <<'EOF'
node_modules
.next
.git
.env
data
tmp
*.md
EOF
```

### 3.4 Create `docker-compose.yml`

```bash
cat > docker-compose.yml <<'EOF'
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: learn-chinese-app
    restart: unless-stopped
    ports:
      - "3000:3000"
    env_file:
      - .env
    volumes:
      - ./data:/app/data
    healthcheck:
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:3000"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s
EOF
```

### 3.5 Create the `.env` file

```bash
cat > .env <<'EOF'
OPENAI_API_KEY=<OPENAI_API_KEY>
DEEPGRAM_API_KEY=<DEEPGRAM_API_KEY>
NODE_ENV=production
EOF
```

> **Security**: lock down the file permissions:
>
> ```bash
> chmod 600 .env
> ```

### 3.6 Create the data directory (if it doesn't exist)

```bash
mkdir -p data
```

### 3.7 Build and run

```bash
docker compose up -d --build
```

### 3.8 Verify the deployment

```bash
# Check container status
docker compose ps

# Check logs (follow mode, Ctrl+C to exit)
docker compose logs -f --tail=50

# Quick health check
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000
# Expected: 200
```

### 3.9 Verify yt-dlp and ffmpeg inside the container

```bash
docker compose exec app yt-dlp --version
# Expected: 2025.x.x or later

docker compose exec app ffmpeg -version
# Expected: ffmpeg version 6.x.x ...

docker compose exec app ffprobe -version
# Expected: ffprobe version 6.x.x ...
```

---

## Part 4 — Networking / Windows Firewall

> Commands below run in **PowerShell (Admin)** on the Windows host.

### 4.1 Option A — Expose port 3000 directly (quick & simple)

```powershell
New-NetFirewallRule -DisplayName "Allow TCP 3000 (Learn Chinese)" `
  -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
```

Your app is now reachable at `http://<VPS_IP>:3000`.

### 4.2 Option B — Open ports 80 and 443 (for Nginx reverse proxy)

```powershell
New-NetFirewallRule -DisplayName "Allow HTTP 80" `
  -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any

New-NetFirewallRule -DisplayName "Allow HTTPS 443" `
  -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow -Profile Any
```

### 4.3 Port forwarding from Windows to WSL2

WSL2 gets a virtual NAT IP that changes on reboot. You need to forward traffic from the Windows host to WSL2.

#### Create the port-forward script

Save as `C:\Scripts\wsl-port-forward.ps1`:

```powershell
# Remove old rules
netsh interface portproxy reset

# Get the WSL2 IP address
$wslIp = (wsl -d Ubuntu-22.04 -- hostname -I).Trim().Split(' ')[0]
Write-Host "WSL2 IP: $wslIp"

# Forward port 3000 (direct access)
netsh interface portproxy add v4tov4 listenport=3000 listenaddress=0.0.0.0 connectport=3000 connectaddress=$wslIp

# Forward port 80 (Nginx HTTP)
netsh interface portproxy add v4tov4 listenport=80 listenaddress=0.0.0.0 connectport=80 connectaddress=$wslIp

# Forward port 443 (Nginx HTTPS)
netsh interface portproxy add v4tov4 listenport=443 listenaddress=0.0.0.0 connectport=443 connectaddress=$wslIp

# Verify
netsh interface portproxy show all
```

Run it:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Scripts\wsl-port-forward.ps1
```

#### Auto-run on Windows startup via Task Scheduler

```powershell
$action  = New-ScheduledTaskAction -Execute "powershell.exe" `
           -Argument "-ExecutionPolicy Bypass -File C:\Scripts\wsl-port-forward.ps1"
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "WSL2 Port Forward" -Action $action -Trigger $trigger -Principal $principal -Force
```

### 4.4 Cloud provider firewall

> [!IMPORTANT]
> If your VPS provider has a separate cloud firewall / security group (e.g., AWS, Azure, Vultr, Contabo), you **must also allow** TCP ports 3000, 80, and/or 443 there. The Windows Firewall rules alone are not enough.

---

## Part 5 — Production Setup: Nginx Reverse Proxy + SSL

> All commands in this section run **inside Ubuntu WSL**.

### 5.1 Install Nginx

```bash
sudo apt-get install -y nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### 5.2 Configure Nginx (HTTP only, no domain)

```bash
sudo tee /etc/nginx/sites-available/learn-chinese > /dev/null <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }
}
EOF

# Enable the site
sudo ln -sf /etc/nginx/sites-available/learn-chinese /etc/nginx/sites-enabled/learn-chinese
sudo rm -f /etc/nginx/sites-enabled/default

# Test and reload
sudo nginx -t
sudo systemctl reload nginx
```

Your app is now reachable at `http://<VPS_IP>` (port 80).

### 5.3 Configure Nginx with a domain + SSL (certbot)

> **Skip this section if you do not have a domain.**

#### Prerequisites

- DNS A record: `<MY_DOMAIN>` → `<VPS_IP>`  
- Ports 80 and 443 open on **both** the Windows Firewall and your cloud provider firewall.
- Port forwarding script from Part 4.3 is running.

#### Update Nginx config with your domain

```bash
sudo tee /etc/nginx/sites-available/learn-chinese > /dev/null <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name <MY_DOMAIN>;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }
}
NGINX

sudo nginx -t
sudo systemctl reload nginx
```

#### Install certbot and obtain SSL certificate

```bash
sudo apt-get install -y certbot python3-certbot-nginx

sudo certbot --nginx -d <MY_DOMAIN> \
  --non-interactive --agree-tos \
  --email your-email@example.com \
  --redirect
```

Certbot will automatically:
1. Obtain a Let's Encrypt certificate
2. Modify the Nginx config to serve HTTPS on 443
3. Add an HTTP → HTTPS redirect

#### Verify auto-renewal

```bash
sudo certbot renew --dry-run
```

#### Set up a cron for renewal (certbot usually does this, but just in case)

```bash
echo "0 3 * * * root certbot renew --quiet" | sudo tee /etc/cron.d/certbot-renew
```

---

## Part 6 — Updating the App

When you push new code to GitHub, update the running app without losing your SQLite database:

```bash
cd /opt/web_learn_chinese

# Pull latest code
git pull origin main

# Rebuild and restart (data volume is preserved)
docker compose up -d --build

# Verify
docker compose ps
docker compose logs --tail=20
```

> [!NOTE]
> The `./data:/app/data` volume mount ensures your SQLite database persists across rebuilds and container recreation. **Never** run `docker compose down -v` — the `-v` flag deletes named volumes.

### Optional: zero-downtime rolling update

If you want to avoid any gap:

```bash
# Build the new image first
docker compose build

# Recreate the container using the new image
docker compose up -d --force-recreate --no-deps app
```

---

## Part 7 — Ensuring WSL + Docker Auto-Start on Boot

WSL2 does not start automatically on Windows boot. Use a scheduled task.

### 7.1 Create a startup script

Save as `C:\Scripts\wsl-autostart.ps1`:

```powershell
# Start WSL and Docker
wsl -d Ubuntu-22.04 -- bash -c "sudo systemctl start docker && cd /opt/web_learn_chinese && docker compose up -d"

# Wait for WSL to be ready, then set up port forwarding
Start-Sleep -Seconds 10
& "C:\Scripts\wsl-port-forward.ps1"
```

### 7.2 Register the scheduled task

```powershell
$action  = New-ScheduledTaskAction -Execute "powershell.exe" `
           -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File C:\Scripts\wsl-autostart.ps1"
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "WSL2 AutoStart" -Action $action -Trigger $trigger `
  -Settings $settings -Principal $principal -Force
```

---

## Part 8 — Common Issues & Diagnostics

### 8.1 WSL2 not available / nested virtualization disabled

**Symptom**: `wsl --install` fails or `wsl -l -v` shows VERSION 1.

**Diagnosis**:

```powershell
# Check if Hyper-V / virtualization is available
systeminfo | findstr /i "Hyper-V"
```

**Fix**: Your VPS provider must enable **nested virtualization** on the KVM host. Contact their support if you see `Hyper-V Requirements: A hypervisor has been detected. Features required for Hyper-V will not be displayed.` (this is actually OK — it means KVM is passing through virt). If you see `Hyper-V Requirements: VM Monitor Mode Extensions: No`, nested virt is disabled.

---

### 8.2 Docker service not starting

**Symptom**: `sudo systemctl start docker` fails.

**Diagnosis**:

```bash
# Check systemd is running
ps -p 1 -o comm=
# Must show "systemd". If it shows "init", fix /etc/wsl.conf (Part 2.1)

# Check Docker logs
sudo journalctl -u docker --no-pager -n 50

# Check if iptables works
sudo iptables -L
# If it fails, install iptables-legacy:
sudo update-alternatives --set iptables /usr/sbin/iptables-legacy
sudo update-alternatives --set ip6tables /usr/sbin/ip6tables-legacy
sudo systemctl restart docker
```

---

### 8.3 Port not reachable from the internet

**Symptom**: App works at `localhost:3000` inside WSL but not from your browser via `<VPS_IP>:3000`.

**Checklist**:

```powershell
# 1. Verify Windows Firewall rule exists
Get-NetFirewallRule -DisplayName "*3000*" | Format-Table Name,Enabled,Direction

# 2. Verify port proxy is set
netsh interface portproxy show all

# 3. Re-run the port forward script if WSL IP changed
powershell -ExecutionPolicy Bypass -File C:\Scripts\wsl-port-forward.ps1

# 4. Test from Windows itself (in PowerShell)
Test-NetConnection -ComputerName localhost -Port 3000
```

```bash
# 5. Inside WSL, check the app is actually listening
ss -tlnp | grep 3000
```

**Don't forget**: Check your cloud provider's security group / firewall dashboard.

---

### 8.4 Permission errors on volume mount (`./data`)

**Symptom**: App crashes with `SQLITE_CANTOPEN` or `EACCES` on `/app/data`.

**Fix**:

```bash
# On the host (WSL), fix ownership
sudo chown -R 1000:1000 /opt/web_learn_chinese/data

# Or run the container as root (less secure, use as last resort).
# In docker-compose.yml, add under the app service:
#   user: "root"
```

If the issue persists, check the data directory is on the **Linux filesystem** (`/opt/...`), not a Windows mount (`/mnt/c/...`). Windows mounts have limited permission support.

---

### 8.5 Nginx 502 Bad Gateway

**Symptom**: Nginx returns 502 when accessing the site.

**Diagnosis**:

```bash
# Check if the Next.js container is running
docker compose ps

# Check if the app is listening on port 3000
curl -I http://127.0.0.1:3000

# If the container is restarting, check logs
docker compose logs --tail=50 app

# Check Nginx error log
sudo tail -20 /var/log/nginx/error.log
```

**Common causes**:
- The Docker container crashed or is still starting (check health: `docker compose ps`)
- Nginx is trying to connect before the app has started (increase `proxy_read_timeout` or add a startup delay)

---

### 8.6 Certbot ACME challenge failing

**Symptom**: `certbot` fails with "connection refused" or "unauthorized".

**Checklist**:

1. **DNS**: Verify the A record resolves to your VPS IP:
   ```bash
   dig +short <MY_DOMAIN>
   # Must return <VPS_IP>
   ```

2. **Port 80 open**: Certbot needs port 80 for the HTTP-01 challenge.
   ```powershell
   # On Windows, verify:
   Test-NetConnection -ComputerName <VPS_IP> -Port 80
   ```

3. **Port forwarding active**: The port forward script must have run after the latest WSL start.
   ```powershell
   netsh interface portproxy show all
   ```

4. **Nginx is running and listening on port 80**:
   ```bash
   sudo systemctl status nginx
   ss -tlnp | grep :80
   ```

5. **No other service on port 80**:
   ```bash
   sudo lsof -i :80
   ```

---

### 8.7 WSL2 IP changes after reboot

**Symptom**: Everything worked, then after a reboot ports are unreachable.

**Fix**: This is expected — WSL2 uses a dynamic NAT IP. The port-forward script (`C:\Scripts\wsl-port-forward.ps1`) must run every time Windows boots. If you set up the scheduled task in Part 7, it should be automatic. Otherwise, re-run manually:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Scripts\wsl-port-forward.ps1
```

---

## Quick Reference — Complete Command Flow

```text
┌─────────────────────────────────────────────────────────────┐
│  WINDOWS POWERSHELL (ADMIN)                                 │
│                                                             │
│  1. Enable WSL + VirtualMachinePlatform features            │
│  2. Reboot                                                  │
│  3. wsl --set-default-version 2                             │
│  4. wsl --install -d Ubuntu-22.04                           │
│  5. Firewall rules + port forward script                    │
│  6. Scheduled tasks for auto-start                          │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  UBUNTU 22.04 (WSL2)                                │    │
│  │                                                     │    │
│  │  1. Enable systemd in /etc/wsl.conf                 │    │
│  │  2. Install Docker Engine + compose plugin          │    │
│  │  3. Clone repo to /opt/web_learn_chinese            │    │
│  │  4. Create Dockerfile, docker-compose.yml, .env     │    │
│  │  5. docker compose up -d --build                    │    │
│  │  6. (Optional) Nginx + certbot                      │    │
│  │                                                     │    │
│  │  ┌─────────────────────────────────────────────┐    │    │
│  │  │  DOCKER CONTAINER                           │    │    │
│  │  │                                             │    │    │
│  │  │  Node 20 + Next.js 16                       │    │    │
│  │  │  + ffmpeg + ffprobe + yt-dlp                │    │    │
│  │  │  + SQLite data at /app/data (volume)        │    │    │
│  │  │  Listening on :3000                         │    │    │
│  │  └─────────────────────────────────────────────┘    │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```
