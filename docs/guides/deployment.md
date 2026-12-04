# Deployment Guide

This guide covers deploying the platform to a Linux VPS (Ubuntu 22.04). Adjust commands for your cloud provider as needed.

---

## Pre-deployment checklist

- [ ] Strong, unique `JWT_SECRET` (32+ random chars)
- [ ] `NODE_ENV=production`
- [ ] `HF_API_KEY` set
- [ ] `FRONTEND_URL` points to your production domain
- [ ] SSL certificate provisioned (see below)
- [ ] SQLite file is on a persistent volume (not ephemeral)
- [ ] Database backed up before every deploy

---

## 1 — Server prerequisites

```bash
# Node.js 18 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# PM2 — production process manager
npm install -g pm2

# Nginx — reverse proxy
sudo apt install -y nginx

# Certbot — free SSL
sudo apt install -y certbot python3-certbot-nginx
```

---

## 2 — Deploy the application

```bash
# Clone on the server
git clone <repo-url> /var/www/rural-health-care
cd /var/www/rural-health-care

# Backend
cd backend
npm install --omit=dev
cp .env.example .env
# Edit .env with production values
npm run migrate

# Frontend — build static assets
cd ..
npm install
npm run build
# Output is in dist/
```

---

## 3 — Start backend with PM2

Create `backend/ecosystem.config.js`:

```js
module.exports = {
  apps: [{
    name: 'rural-health-backend',
    script: 'src/server.js',
    cwd: '/var/www/rural-health-care/backend',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '512M',
    error_file: '/var/log/pm2/rural-health-error.log',
    out_file: '/var/log/pm2/rural-health-out.log'
  }]
};
```

```bash
cd /var/www/rural-health-care/backend
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow the printed command to enable on boot
```

---

## 4 — Nginx configuration

```nginx
# /etc/nginx/sites-available/rural-health-care

server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # Serve React SPA
    root /var/www/rural-health-care/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests to backend
    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
    }

    # Proxy health check
    location /health {
        proxy_pass http://localhost:5000;
    }

    # Proxy WebSocket (Socket.IO)
    location /socket.io/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/rural-health-care /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

---

## 5 — SSL certificate

```bash
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Certbot auto-renews. Verify with `sudo certbot renew --dry-run`.

---

## 6 — Automated deploys

A minimal deploy script (`scripts/deploy.sh`):

```bash
#!/bin/bash
set -e
cd /var/www/rural-health-care

git pull origin main

cd backend
npm install --omit=dev
npm run migrate
pm2 restart rural-health-backend

cd ..
npm install
npm run build

echo "Deploy complete."
```

---

## Monitoring

```bash
# View live backend logs
pm2 logs rural-health-backend

# Process status
pm2 status

# Nginx access logs
sudo tail -f /var/log/nginx/access.log
```

---

## SQLite in production — notes

SQLite is suitable for single-node deployments with moderate traffic (thousands of users). If the platform needs to scale horizontally or handle high write concurrency, migrate to PostgreSQL. The schema is compatible — only the connection config and query driver need to change. See [ADR-002](../decisions/ADR-002-sqlite-vs-postgresql.md) for context.

---

## Rolling back

```bash
cd /var/www/rural-health-care
git log --oneline -10          # Find the commit to roll back to
git checkout <commit-hash>
cd backend && npm run migrate  # Migrations are forward-only; check manually
pm2 restart rural-health-backend
npm run build
```
