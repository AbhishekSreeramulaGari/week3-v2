# Cash Flow Forecast Assistant

A production-ready AI-powered financial forecasting application that predicts short-term liquidity using historical transaction data and provides intelligent insights.

## Features

- **Full Authentication System**: Secure JWT-based authentication with bcrypt password hashing
- **Financial Dashboard**: Modern, responsive UI with real-time metrics
- **Cash Flow Forecasting**: ML-based predictions for 7-day and 30-day forecasts
- **AI Insights**: LLM-powered financial analysis and recommendations
- **RAG Chat Assistant**: Ask questions about your finances using vector database retrieval
- **CSV Upload**: Bulk import transactions from CSV files
- **Advanced Security**: Rate limiting, reCAPTCHA, helmet, input validation

## Tech Stack

### Frontend
- React 18 with Vite
- TailwindCSS for styling
- Recharts for data visualization
- Axios for API calls
- React Router for navigation

### Backend
- Node.js with Express.js
- PostgreSQL for relational data
- ChromaDB for vector storage
- OpenAI/Gemini API for LLM
- JWT authentication
- Comprehensive security middleware

## Project Structure

```
cash-flow-forecast/
├── client/                 # Frontend React application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   │   ├── Sidebar.jsx
│   │   │   ├── TopNavbar.jsx
│   │   │   ├── MetricCard.jsx
│   │   │   ├── ChartCard.jsx
│   │   │   ├── InsightCard.jsx
│   │   │   └── ChatAssistant.jsx
│   │   ├── pages/          # Page components
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   └── Dashboard.jsx
│   │   ├── services/       # API service layer
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
│
└── server/                 # Backend API
    ├── routes/             # API route handlers
    │   ├── auth.js
    │   ├── transactions.js
    │   ├── forecast.js
    │   └── ai.js
    ├── services/           # Business logic
    │   ├── forecastService.js
    │   ├── aiService.js
    │   └── vectorService.js
    ├── middleware/         # Express middleware
    │   ├── authMiddleware.js
    │   ├── rateLimiter.js
    │   ├── recaptcha.js
    │   └── validation.js
    ├── db/                 # Database configuration
    │   ├── postgres.js
    │   └── schema.sql
    ├── index.js
    └── package.json
```

## Prerequisites

Before running this project, ensure you have:

- Node.js (v18 or higher)
- PostgreSQL (v14 or higher)
- npm or yarn
- OpenAI API key OR Google Gemini API key
- (Optional) ChromaDB for vector storage

## Installation & Setup

### 1. Clone and Install Dependencies

```bash
# Navigate to project directory
cd "c:\code\week3 v2"

# Install backend dependencies
npm install

# Install frontend dependencies
cd client
npm install
cd ..
```

### 2. Set Up PostgreSQL Database

```bash
# Create database
psql -U postgres
CREATE DATABASE cashflow_db;
\q

# Run schema
psql -U postgres -d cashflow_db -f server/db/schema.sql
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and update with your values:

```bash
cp .env.example .env
```

Edit `.env`:

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=cashflow_db
DB_USER=postgres
DB_PASSWORD=your_postgres_password

# JWT Secret (generate a strong random string)
JWT_SECRET=your_secure_jwt_secret_key_here

# Port
PORT=5000

# LLM Configuration (choose one)
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-your-openai-api-key

# OR use Gemini
# LLM_PROVIDER=gemini
# GEMINI_API_KEY=your-gemini-api-key

# Google reCAPTCHA (optional for development)
RECAPTCHA_SECRET_KEY=your_recaptcha_secret

# ChromaDB (optional)
CHROMA_HOST=http://localhost:8000

# Frontend URL
FRONTEND_URL=http://localhost:5173
```

### 4. Configure Frontend Environment

Create `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

## Running the Application

### Option 1: Run Backend and Frontend Separately

**Terminal 1 - Backend:**
```bash
npm start
# Server runs on http://localhost:5000
```

**Terminal 2 - Frontend:**
```bash
cd client
npm run dev
# Frontend runs on http://localhost:5173
```

### Option 2: Development Mode

```bash
# Backend with auto-reload
npm run dev

# Frontend (in separate terminal)
cd client
npm run dev
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Transactions
- `GET /api/transactions` - Get all user transactions
- `POST /api/transactions` - Create new transaction
- `POST /api/transactions/upload` - Upload CSV file
- `DELETE /api/transactions/:id` - Delete transaction

### Forecast
- `GET /api/forecast` - Generate cash flow forecast
- `GET /api/forecast/stored` - Get stored forecasts
- `GET /api/forecast/metrics` - Get financial metrics

### AI
- `POST /api/ai/insights` - Generate AI insights
- `GET /api/ai/insights` - Get stored insights
- `POST /api/ai/chat` - Chat with AI assistant

## Database Schema

### Users Table
```sql
- id: SERIAL PRIMARY KEY
- name: VARCHAR(255)
- email: VARCHAR(255) UNIQUE
- password_hash: VARCHAR(255)
- created_at: TIMESTAMP
```

### Transactions Table
```sql
- id: SERIAL PRIMARY KEY
- user_id: INTEGER (FK to users)
- date: DATE
- category: VARCHAR(100)
- type: VARCHAR(20) (income/expense)
- amount: DECIMAL(12,2)
- description: TEXT
- created_at: TIMESTAMP
```

### Forecasts Table
```sql
- id: SERIAL PRIMARY KEY
- user_id: INTEGER (FK to users)
- forecast_date: DATE
- predicted_balance: DECIMAL(12,2)
- confidence_level: VARCHAR(20)
- created_at: TIMESTAMP
```

### Insights Table
```sql
- id: SERIAL PRIMARY KEY
- user_id: INTEGER (FK to users)
- insight_text: TEXT
- insight_type: VARCHAR(50)
- created_at: TIMESTAMP
```

## CSV Upload Format

Upload transaction data using this CSV format:

```csv
date,category,type,amount,description
2024-01-15,Groceries,expense,120.50,Weekly shopping
2024-01-16,Salary,income,3000.00,Monthly salary
2024-01-17,Utilities,expense,85.00,Electric bill
```

**Required columns:**
- `date`: ISO date format (YYYY-MM-DD)
- `category`: Transaction category
- `type`: Either "income" or "expense"
- `amount`: Positive number
- `description`: Optional description

## Security Features

1. **Rate Limiting**
   - 100 requests per 15 minutes for general API
   - 5 login attempts per 10 minutes

2. **Input Validation**
   - express-validator for all inputs
   - SQL injection protection
   - XSS prevention

3. **Authentication**
   - JWT tokens with 7-day expiry
   - bcrypt password hashing (10 rounds)
   - Secure password requirements

4. **Security Headers**
   - Helmet middleware
   - CORS configuration
   - Content Security Policy

5. **Bot Protection**
   - Google reCAPTCHA integration

## AI Features

### Cash Flow Forecasting
The system uses a moving average algorithm to predict future cash flow:
- Analyzes historical transaction patterns
- Calculates daily income and expense trends
- Generates 7-day and 30-day forecasts with confidence levels
- Accounts for volatility in predictions

### AI Insights
Uses LLM (OpenAI GPT or Google Gemini) to:
- Analyze spending behavior
- Identify financial risks
- Provide actionable recommendations
- Detect unusual patterns

### RAG Chat Assistant
Combines ChromaDB vector search with LLM:
- Stores embeddings of transactions and summaries
- Retrieves relevant context for user questions
- Generates contextual answers based on user's data

## Troubleshooting

### Database Connection Issues
```bash
# Check PostgreSQL is running
pg_isready

# Verify credentials
psql -U postgres -d cashflow_db
```

### Port Already in Use
```bash
# Change PORT in .env file
PORT=5001

# Or kill process using port
# Windows:
netstat -ano | findstr :5000
taskkill /PID <pid> /F

# Linux/Mac:
lsof -ti:5000 | xargs kill
```

### LLM API Errors
- Verify API key is correct
- Check API quota/billing
- Ensure LLM_PROVIDER matches your API key type
- Application works with mock insights if LLM is unavailable

### ChromaDB Connection
- ChromaDB is optional
- App functions normally without it (RAG features disabled)
- To use ChromaDB, run: `pip install chromadb && chroma run`

## Production Deployment

### Environment Variables
- Use strong JWT secret (at least 32 characters)
- Enable reCAPTCHA with valid keys
- Set NODE_ENV=production
- Use secure database credentials
- Configure proper CORS origins

### Database
- Use connection pooling
- Set up regular backups
- Enable SSL connections
- Use prepared statements (already implemented)

### Security
- Enable HTTPS
- Set secure cookie flags
- Implement CSRF protection
- Add request logging
- Set up monitoring

## Development Tips

### Adding New Features
1. Backend: Create service → Add route → Update middleware
2. Frontend: Create component → Add to page → Connect API

### Testing Transactions
Sample CSV file is provided in `/docs/sample-transactions.csv`

### Database Reset
```bash
psql -U postgres -d cashflow_db -f server/db/schema.sql
```

## License

This project is licensed under the ISC License.

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review API endpoint documentation
3. Verify environment variables are set correctly
4. Check database connection and schema

## Future Enhancements

- Multi-currency support
- Budget planning features
- Email notifications
- Mobile app
- Advanced analytics
- Export reports (PDF/Excel)
- Recurring transaction templates
- Bill reminders

---

Built with ❤️ using React, Node.js, PostgreSQL, and AI
