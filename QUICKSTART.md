# Quick Start Guide

## Getting Started in 5 Minutes

### Step 1: Install Dependencies

```bash
# Backend
npm install

# Frontend
cd client
npm install
cd ..
```

### Step 2: Set Up Database

```bash
# Create PostgreSQL database
psql -U postgres -c "CREATE DATABASE cashflow_db;"

# Run schema
psql -U postgres -d cashflow_db -f server/db/schema.sql
```

### Step 3: Configure Environment

Copy and edit `.env`:

```bash
cp .env.example .env
```

Minimum required settings:
```env
DB_PASSWORD=your_postgres_password
JWT_SECRET=your_random_secret_key_here
OPENAI_API_KEY=sk-your-key-here
```

### Step 4: Run the Application

**Terminal 1:**
```bash
npm start
```

**Terminal 2:**
```bash
cd client
npm run dev
```

### Step 5: Access the App

1. Open http://localhost:5173
2. Click "Create Account"
3. Register with your email
4. Upload `sample-transactions.csv` from the project root
5. View your dashboard with AI insights!

## Quick Tips

- Default login: Use the account you just created
- Sample data: Use the provided `sample-transactions.csv`
- Chat assistant: Click the blue chat button in bottom-right
- Forecasts: Automatically generated when you add transactions

## Troubleshooting

**Can't connect to database?**
- Check PostgreSQL is running
- Verify DB_PASSWORD in .env

**Port already in use?**
- Change PORT in .env
- Or kill the process: `netstat -ano | findstr :5000`

**LLM not working?**
- Add OPENAI_API_KEY or GEMINI_API_KEY to .env
- App works with mock insights if no API key

Need more help? See the full README.md
