# Production Deployment Guide

## Prerequisites

- Node.js v18+ server
- PostgreSQL database (managed or self-hosted)
- Domain name with SSL certificate
- OpenAI or Gemini API key
- (Optional) ChromaDB instance

---

## Environment Setup

### 1. Production Environment Variables

Create production `.env`:

```env
# Node Environment
NODE_ENV=production

# Database (use connection pooling)
DB_HOST=your-db-host.com
DB_PORT=5432
DB_NAME=cashflow_prod
DB_USER=cashflow_user
DB_PASSWORD=strong_secure_password_here
DB_SSL=true

# JWT Secret (generate strong random string)
JWT_SECRET=your_very_long_random_secret_key_minimum_32_characters

# Server Port
PORT=5000

# LLM Configuration
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-prod-your-openai-key

# Google reCAPTCHA v3
RECAPTCHA_SECRET_KEY=your_production_recaptcha_secret

# ChromaDB (optional)
CHROMA_HOST=https://your-chroma-instance.com
CHROMA_PORT=443

# Frontend URL (your actual domain)
FRONTEND_URL=https://yourdomain.com

# Logging
LOG_LEVEL=info
```

---

## Database Setup

### PostgreSQL Configuration

```sql
-- Create production database
CREATE DATABASE cashflow_prod;

-- Create secure user
CREATE USER cashflow_user WITH ENCRYPTED PASSWORD 'strong_password';

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE cashflow_prod TO cashflow_user;

-- Switch to database
\c cashflow_prod

-- Run schema
\i server/db/schema.sql

-- Grant table permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO cashflow_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO cashflow_user;
```

### Connection Pooling

Update `server/db/postgres.js` for production:

```javascript
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? {
    rejectUnauthorized: false
  } : false,
  max: 20, // Maximum pool size
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

---

## Security Hardening

### 1. HTTPS Configuration

**Using nginx as reverse proxy:**

```nginx
server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Backend proxy
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Frontend
    location / {
        root /var/www/cashflow/client/dist;
        try_files $uri $uri/ /index.html;
    }
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}
```

### 2. Enhanced Helmet Configuration

Update `server/index.js`:

```javascript
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", process.env.FRONTEND_URL],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
}));
```

### 3. JWT Secret Generation

Generate a secure JWT secret:

```bash
# Node.js
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Or using OpenSSL
openssl rand -hex 64
```

---

## Build & Deployment

### 1. Build Frontend

```bash
cd client
npm run build
# Output: client/dist/
```

### 2. Backend Deployment

**Using PM2 (Process Manager):**

```bash
# Install PM2 globally
npm install -g pm2

# Start application
pm2 start server/index.js --name cashflow-api

# Enable startup on system boot
pm2 startup
pm2 save

# View logs
pm2 logs cashflow-api

# Monitor
pm2 monit
```

**PM2 Ecosystem File** (`ecosystem.config.js`):

```javascript
module.exports = {
  apps: [{
    name: 'cashflow-api',
    script: './server/index.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm Z',
  }]
};
```

Start with: `pm2 start ecosystem.config.js`

---

## Docker Deployment

### Dockerfile (Backend)

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY server/ ./server/
COPY .env ./

EXPOSE 5000

CMD ["node", "server/index.js"]
```

### docker-compose.yml

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:14-alpine
    environment:
      POSTGRES_DB: cashflow_db
      POSTGRES_USER: cashflow_user
      POSTGRES_PASSWORD: secure_password
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./server/db/schema.sql:/docker-entrypoint-initdb.d/schema.sql
    ports:
      - "5432:5432"

  backend:
    build: .
    ports:
      - "5000:5000"
    environment:
      NODE_ENV: production
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: cashflow_db
      DB_USER: cashflow_user
      DB_PASSWORD: secure_password
    depends_on:
      - postgres
    restart: unless-stopped

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./client/dist:/usr/share/nginx/html
      - ./nginx.conf:/etc/nginx/conf.d/default.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - backend
    restart: unless-stopped

volumes:
  postgres_data:
```

Deploy: `docker-compose up -d`

---

## Monitoring & Logging

### 1. Enhanced Logging

Install Winston:

```bash
npm install winston
```

Create `server/utils/logger.js`:

```javascript
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.simple(),
  }));
}

export default logger;
```

### 2. Health Check Endpoint

Add to `server/index.js`:

```javascript
app.get('/health', async (req, res) => {
  try {
    // Check database
    await pool.query('SELECT 1');
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      database: 'connected',
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});
```

### 3. Application Monitoring

Consider integrating:
- **Sentry** - Error tracking
- **DataDog** - Application monitoring
- **New Relic** - Performance monitoring
- **LogRocket** - Session replay

---

## Database Backup

### Automated PostgreSQL Backup

```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/backups/postgres"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/cashflow_$DATE.sql.gz"

# Create backup
pg_dump -h localhost -U cashflow_user cashflow_prod | gzip > $BACKUP_FILE

# Keep only last 30 days
find $BACKUP_DIR -name "cashflow_*.sql.gz" -mtime +30 -delete

echo "Backup completed: $BACKUP_FILE"
```

Schedule with cron:
```bash
# Run daily at 2 AM
0 2 * * * /path/to/backup.sh
```

---

## Performance Optimization

### 1. Database Indexes

Already included in schema.sql:
```sql
CREATE INDEX idx_transactions_user_id ON transactions(user_id);
CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_forecasts_user_id ON forecasts(user_id);
CREATE INDEX idx_insights_user_id ON insights(user_id);
```

### 2. Caching (Optional)

Add Redis for caching:

```javascript
import redis from 'redis';

const client = redis.createClient({
  host: process.env.REDIS_HOST,
  port: process.env.REDIS_PORT,
});

// Cache forecast results
const cacheKey = `forecast_${userId}_${days}`;
const cached = await client.get(cacheKey);
if (cached) return JSON.parse(cached);

// ... generate forecast ...
await client.setex(cacheKey, 3600, JSON.stringify(result)); // 1 hour
```

### 3. Frontend CDN

Serve static assets from CDN:
- Cloudflare
- AWS CloudFront
- Fastly

---

## Environment-Specific Configurations

### Production Checklist

- [ ] Set NODE_ENV=production
- [ ] Use strong JWT secret (64+ chars)
- [ ] Enable HTTPS/SSL
- [ ] Configure proper CORS origins
- [ ] Enable database SSL
- [ ] Set up database backups
- [ ] Configure error monitoring
- [ ] Enable logging
- [ ] Set up health checks
- [ ] Configure rate limits appropriately
- [ ] Use production LLM API keys
- [ ] Enable reCAPTCHA
- [ ] Set secure cookie options
- [ ] Configure firewall rules
- [ ] Set up monitoring alerts
- [ ] Document recovery procedures

---

## Scaling Considerations

### Horizontal Scaling

1. **Load Balancer**: Use nginx or AWS ALB
2. **Stateless Backend**: JWT tokens enable easy scaling
3. **Shared Database**: All instances connect to same PostgreSQL
4. **Session Storage**: Use Redis for shared sessions

### Database Scaling

1. **Read Replicas**: For read-heavy workloads
2. **Connection Pooling**: Already implemented
3. **Query Optimization**: Use EXPLAIN ANALYZE
4. **Partitioning**: For large transaction tables

---

## Cost Optimization

### LLM API Costs

- Use GPT-3.5-turbo (cheaper than GPT-4)
- Implement response caching
- Set max_tokens limits
- Monitor usage with quotas

### Database Costs

- Use managed PostgreSQL (AWS RDS, Digital Ocean)
- Right-size instance based on usage
- Enable automatic backups
- Use reserved instances for savings

---

## Disaster Recovery

### Backup Strategy

1. **Database**: Daily automated backups
2. **Environment Variables**: Secure vault storage
3. **Code**: Git repository with tags
4. **Logs**: Centralized log storage

### Recovery Procedure

1. Restore database from backup
2. Deploy latest stable version
3. Configure environment variables
4. Verify health checks
5. Monitor error rates

---

## Compliance

### Data Protection

- Hash all passwords (bcrypt)
- Encrypt sensitive data at rest
- Use HTTPS for data in transit
- Implement data retention policies
- Enable audit logging

### GDPR Considerations

- User data export functionality
- Account deletion with cascade
- Privacy policy compliance
- Cookie consent management

---

## Post-Deployment

### Monitoring Commands

```bash
# Check application status
pm2 status

# View application logs
pm2 logs cashflow-api --lines 100

# Monitor resources
pm2 monit

# Restart application
pm2 restart cashflow-api

# Check database connections
psql -h localhost -U cashflow_user -d cashflow_prod -c "SELECT count(*) FROM pg_stat_activity;"
```

### Testing Production

```bash
# Health check
curl https://yourdomain.com/health

# API test
curl https://yourdomain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

---

## Support & Maintenance

### Regular Tasks

- **Daily**: Monitor error logs
- **Weekly**: Review performance metrics
- **Monthly**: Database optimization, backup verification
- **Quarterly**: Security audit, dependency updates

### Update Procedure

1. Test updates in staging environment
2. Create database backup
3. Deploy during low-traffic period
4. Monitor error rates for 24 hours
5. Keep rollback plan ready

---

**Production deployment complete! Monitor closely for the first 24-48 hours.**
