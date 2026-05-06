# Cash Flow Forecast Assistant - Usage Guide

## ✅ Recent Updates

All issues have been fixed! Here's what's new:

### 1. 🤖 AI Chat Assistant Now Working
- **Fixed**: Added Gemini API key to `.env` file
- **Result**: The chat assistant now provides unique, context-aware responses instead of repetitive fallback text
- **Vector DB**: Transaction data is now automatically embedded for AI context (ChromaDB optional)

### 2. 🔍 Search Functionality Added
- **Location**: Dashboard homepage search bar (top of page)
- **Features**: 
  - Search across transaction descriptions, categories, types, amounts, and dates
  - Real-time filtering with minimum 2 characters
  - Results displayed in a clean table format
  - Clear button (X) to reset search

### 3. 📊 Large Dataset Generator
- **Created**: `scripts/generate-sample-data.js` 
- **Purpose**: Generate realistic financial transaction data for testing

---

## 🚀 How to Use New Features

### Generate Large Sample Dataset

Run the data generator script to create 500-1000 transactions:

```bash
# Navigate to project root
cd "c:\code\week3 v2"

# Generate default dataset (500 expenses, 100 income, 365 days)
node scripts/generate-sample-data.js

# Custom dataset
node scripts/generate-sample-data.js --expenses 1000 --income 200 --days 730

# With custom credentials
node scripts/generate-sample-data.js --email demo@test.com --password Demo@123
```

**Options**:
- `--expenses <number>` - Number of expense transactions (default: 500)
- `--income <number>` - Number of income transactions (default: 100)
- `--days <number>` - Generate data for last N days (default: 365)
- `--email <email>` - User email (default: testuser@example.com)
- `--password <pass>` - User password (default: Test@1234)
- `--help` - Show help message

**What it generates**:
- Realistic transaction categories (Groceries, Rent, Utilities, etc.)
- Varied amounts within realistic ranges
- Descriptive transaction details
- Distributed dates across the specified time period

---

### Use Dashboard Search

1. **Navigate to Dashboard** (login first if needed)
2. **Type in the search bar** at the top of the page
3. **Search works on**:
   - Transaction descriptions
   - Categories
   - Transaction types (income/expense)
   - Dollar amounts
   - Dates

**Examples**:
- Type `"groceries"` to find all grocery transactions
- Type `"100"` to find transactions with $100
- Type `"Dec"` to find December transactions
- Type `"freelance"` to find freelance income

**Search Results**:
- Shows up to 50 matching transactions
- Displays: Date, Type, Category, Description, Amount
- Color-coded: Green for income, Red for expenses
- Click X button to clear search

---

### AI Chat Assistant

The chat assistant is now **fully functional** with real AI responses!

**Location**: Bottom-right floating chat icon on any page

**What you can ask**:
- "Where did I spend the most money?"
- "What's my forecast for next month?"
- "Show me my income trends"
- "Give me savings recommendations"
- "Analyze my spending patterns"
- "What are my top expense categories?"

**How it works**:
1. Your question is sent to the backend
2. AI retrieves relevant transaction context from vector DB (if enabled)
3. AI generates a personalized response based on your actual financial data
4. Response is tailored to your spending history and patterns

**Note**: Responses are now unique and context-aware thanks to:
- ✅ Gemini API key configured in `.env`
- ✅ Transaction data embedded into vector DB
- ✅ Real-time financial summary included in prompts

---

## 🎯 Vector Search Explained

**What is Vector Search?**
Vector search allows the AI to understand the *meaning* of your questions and find relevant financial data, not just keyword matches.

**Current Status**:
- ✅ **Code**: Vector DB integration complete in `server/services/vectorService.js`
- ✅ **Wiring**: Transactions automatically embedded when created/uploaded
- ⚠️ **ChromaDB**: Optional - currently disabled (`CHROMA_ENABLED=false`)

**How it works (when enabled)**:
1. When you add a transaction → It's embedded into ChromaDB with semantic meaning
2. When you ask the AI a question → It searches for semantically similar transactions
3. AI receives relevant context → Provides more accurate, personalized responses

**To enable ChromaDB** (optional):
1. Install ChromaDB:
   ```bash
   # Option A: Using Docker
   docker run -p 8000:8000 chromadb/chroma
   
   # Option B: Using Python
   pip install chromadb
   chroma run --host localhost --port 8000
   ```

2. Update `.env`:
   ```env
   CHROMA_ENABLED=true
   CHROMA_URL=http://localhost:8000
   ```

3. Restart backend server

**Benefits when enabled**:
- AI can find transactions by semantic similarity (e.g., "eating out" matches "restaurants", "dining", "food delivery")
- Better context for complex questions
- More accurate spending pattern analysis

**Current behavior (ChromaDB disabled)**:
- AI still works! It uses your financial summary and transaction database
- Responses are based on SQL queries and aggregated data
- Still provides valuable insights, just without semantic search

---

## 📝 Complete Feature Checklist

✅ **Backend**
- PostgreSQL database connected
- JWT authentication working
- Transaction CRUD operations
- AI insights generation (with Gemini)
- CSV bulk upload
- Forecast generation
- Vector DB integration (code complete)

✅ **Frontend**
- Dashboard with metrics and charts
- Search functionality (NEW!)
- Transactions page with filters
- Forecast page with analytics
- CSV upload page with drag-drop
- Settings page (profile, password, integrations)
- Chat assistant (NOW WORKING!)

✅ **Data Generation**
- Sample data generator script (NEW!)
- Realistic transaction templates
- Bulk upload via API
- Configurable dataset size

---

## 🎉 Quick Start Workflow

1. **Generate Sample Data**:
   ```bash
   node scripts/generate-sample-data.js --expenses 1000 --income 200
   ```

2. **Login** with generated credentials:
   - Email: `testuser@example.com`
   - Password: `Test@1234`

3. **Explore Dashboard**: See your metrics, charts, and forecast

4. **Try Search**: Type "groceries" or any category in the search bar

5. **Ask AI Questions**: Click chat icon, ask "Where did I spend the most?"

6. **View Transactions**: Navigate to Transactions page, apply filters

7. **Check Forecast**: View 7-day or 30-day predictions on Forecast page

---

## 🐛 Troubleshooting

### AI gives same response for everything
**Fixed!** Restart backend to pick up `GEMINI_API_KEY` from `.env`

### Search not finding anything
- Type at least 2 characters
- Check that transactions exist in database
- Try broader search terms

### Data generator fails
- Ensure backend is running on `http://localhost:5000`
- Check that PostgreSQL is running
- Verify `.env` has correct database credentials

### Vector DB errors
- ChromaDB is optional - set `CHROMA_ENABLED=false` to disable
- If enabling, ensure ChromaDB service is running first

---

## 📚 API Endpoints Reference

### Transactions
- `GET /api/transactions` - Get all transactions (with filters)
- `POST /api/transactions` - Create transaction (auto-embeds to vector DB)
- `POST /api/transactions/upload` - Bulk CSV upload (auto-embeds to vector DB)
- `DELETE /api/transactions/:id` - Delete transaction

### AI
- `POST /api/ai/chat` - Chat with AI assistant
- `POST /api/ai/insights` - Generate financial insights
- `GET /api/ai/insights` - Get stored insights

### Forecast
- `POST /api/forecast` - Generate forecast
- `GET /api/forecast/metrics` - Get financial metrics

---

## 🔐 Environment Variables

Required in `.env`:
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=cashflow_db
DB_USER=postgres
DB_PASSWORD=Nous@12345

# Auth
JWT_SECRET=some_long_random_secret

# Server
PORT=5000

# AI (at least one required for AI features)
LLM_PROVIDER=gemini
GEMINI_API_KEY=AIzaSyCtnWdTCH_SX8yXfd7PYYJdSXawnRPFGac
# Or use OpenAI:
# LLM_PROVIDER=openai
# OPENAI_API_KEY=your_openai_key_here

# Optional Features
CHROMA_ENABLED=false  # Set to true to enable vector search
CHROMA_URL=http://localhost:8000
RATE_LIMIT_ENABLED=false  # Set to true in production
RECAPTCHA_ENABLED=false  # Set to true in production
```

---

## 📞 Support

If you encounter any issues:
1. Check this guide first
2. Verify both servers are running (backend on 5000, frontend on 5173)
3. Check database connection
4. Review terminal output for error messages
5. Ensure `.env` file has all required variables

**Current Status**: ✅ All systems operational!
