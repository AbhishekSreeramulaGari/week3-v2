# RAG (Retrieval-Augmented Generation) Integration Guide

## Overview

The AI Finance Assistant now includes a production-grade RAG system using ChromaDB for intelligent financial advice retrieval. The system intelligently routes queries across three main pathways:

1. **SQL** - Structured financial data queries
2. **RAG** - Knowledge-based financial advice
3. **HYBRID** - Combined data + advice responses

## Intent Classification

The `detectIntent()` function categorizes user queries into 7 types:

### Intent Types

| Intent | Triggers | Response Path | Example |
|--------|----------|---------------|---------|
| `sql` | "how much", "spent", "total", "where did" | SQL Query → DB | "How much did I spend on groceries?" |
| `forecast` | "forecast", "run out", "future", "projection" | Forecast Service | "What's my forecast?" |
| `knowledge` | "how to", "tips", "advice", "strategies" | RAG Retrieval | "How can I save money?" |
| `hybrid` | Mix of data + advice keywords | SQL + RAG Combined | "I spend too much on food, how can I reduce it?" |
| `analysis` | "why", "increase", "decrease" + spending context | SQL Comparison | "Why did my spending increase?" |
| `budget` | "budget", "set budget", "allocate" | RAG + Fallback | "How should I budget my income?" |
| `chat` | General conversation | LLM Chat | "Tell me about your features" |

## Architecture

### Components

#### 1. **ragService.js**
Core RAG service handling:
- Document chunking (400-token chunks)
- ChromaDB client initialization
- Document retrieval and embedding
- RAG prompt generation

**Key Functions:**
```javascript
addDocumentsToChroma(documents)    // Upload advice documents
getRelevantDocs(query, topK=5)     // Retrieve relevant chunks
buildRagPrompt(question, docs)     // Build RAG prompt
callRagLLM(prompt, callLLMFn)      // Execute RAG inference
```

#### 2. **aiService.js**
Updated with:
- `detectIntent()` - New comprehensive intent classifier
- Enhanced `handleChatQuery()` routing logic
- Support for knowledge, hybrid, analysis, and budget intents

#### 3. **ai.js Routes**
New endpoint:
```
POST /ai/rag/documents
- Upload financial advice documents
- Body: { documents: [{ text, source, topic }, ...] }
- Returns: { success, count }
```

## Usage

### 1. Upload Financial Advice Documents

```bash
curl -X POST http://localhost:5000/api/ai/rag/documents \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "documents": [
      {
        "text": "To save money effectively, create a budget allocating 50% to needs, 30% to wants, and 20% to savings. This 50/30/20 rule is proven to build long-term wealth...",
        "source": "saving_guide.pdf",
        "topic": "savings"
      },
      {
        "text": "Reduce dining out by meal planning. The average person spends $250/month on restaurants. Cooking at home costs 60% less...",
        "source": "spending_reduction.pdf",
        "topic": "dining"
      }
    ]
  }'
```

### 2. Query Financial Data (SQL Path)

```bash
curl -X POST http://localhost:5000/api/ai/chat \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "question": "How much did I spend on groceries last month?" }'
```

**Response:**
```json
{
  "success": true,
  "answer": "You spent $450.75 on Groceries in last 30 days across 8 transactions.",
  "source": "sql"
}
```

### 3. Get Financial Advice (RAG Path)

```bash
curl -X POST http://localhost:5000/api/ai/chat \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "question": "How can I reduce my spending on dining?" }'
```

**Response:**
```json
{
  "success": true,
  "answer": "Reduce dining out by meal planning. The average person spends $250/month on restaurants. Cooking at home costs 60% less. Start by planning 5 meals per week at home.",
  "source": "rag"
}
```

### 4. Combined Query (Hybrid Path)

```bash
curl -X POST http://localhost:5000/api/ai/chat \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "question": "I spent a lot on food this month, how can I reduce it?" }'
```

**Response:**
```json
{
  "success": true,
  "answer": "Your spending data:\nYou spent $567.89 on Groceries and Dining in last 30 days across 12 transactions.\n\nFinancial advice:\nReduce dining out by meal planning. The average person spends $250/month on restaurants. Cooking at home costs 60% less. Start by planning 5 meals per week at home.",
  "source": "hybrid"
}
```

## Critical Rules

### ✓ MUST DO

- Use RAG **only** for advice/knowledge queries
- Use SQL **only** for structured data queries
- Enforce `MIN_RELEVANCE_SCORE = 0.4` for RAG responses
- Include source attribution in RAG responses
- Use only retrieved documents for advice
- Chunk documents at 400 tokens (configurable)

### ✗ MUST NOT

- Mix SQL and RAG unless intent === "hybrid"
- Hallucinate financial advice outside documents
- Generate numbers without SQL queries
- Make claims beyond retrieved document scope
- Ignore poor relevance scores (<0.4)

## Configuration

### ragService.js Constants

```javascript
const COLLECTION_NAME = 'financial_advice';
const CHUNK_SIZE = 400;              // tokens per chunk
const CHUNK_OVERLAP = 50;            // overlap between chunks
const MIN_RELEVANCE_SCORE = 0.4;     // cosine similarity threshold
```

### RAG Prompt Rules

The `buildRagPrompt()` enforces:
1. Answer ONLY from retrieved documents
2. No invented advice
3. Practical and actionable responses
4. Source attribution
5. Concise format (2-4 sentences max)

## Example: Adding Financial Advice PDFs

**File: `financial_advice.json`**
```json
{
  "documents": [
    {
      "text": "Emergency Fund Strategy: Build 3-6 months of expenses in a dedicated savings account. Start with $1000 and add 10% of income monthly. This protects against unexpected costs.",
      "source": "emergency_fund_guide.pdf",
      "topic": "emergency_fund"
    },
    {
      "text": "Credit Card Best Practices: Pay full balance monthly to avoid 18-25% interest. Use rewards for cash back (2-5%). Keep utilization below 30%.",
      "source": "credit_guide.pdf",
      "topic": "credit"
    },
    {
      "text": "Investment Basics: Diversify across stocks (60%), bonds (30%), cash (10%). Start with index funds for simplicity. Rebalance yearly.",
      "source": "investment_basics.pdf",
      "topic": "investing"
    }
  ]
}
```

**Upload:**
```bash
curl -X POST http://localhost:5000/api/ai/rag/documents \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d @financial_advice.json
```

## Intent Detection Flow

```
User Question
    ↓
detectIntent(question)
    ├─→ FORECAST? → generateForecast(userId, 60)
    ├─→ ANALYSIS? → executeSqlPlan(comparison)
    ├─→ BUDGET? → getRelevantDocs('budgeting') + RAG LLM
    ├─→ KNOWLEDGE? → getRelevantDocs(question) + RAG LLM
    ├─→ HYBRID? → SQL query + getRelevantDocs() + RAG LLM
    ├─→ SQL? → executeSqlPlan(detailed)
    └─→ CHAT? → LLM fallback (no data)
```

## Error Handling

### Missing Documents
```json
{
  "response": "I don't have relevant financial advice documents to answer this question. Try asking about saving strategies, budgeting tips, or spending reduction."
}
```

### Failed RAG Retrieval
```json
{
  "response": "Unable to provide advice right now. Please try again."
}
```

### No Hybrid Match
```json
{
  "response": "I couldn't find relevant spending data or advice to answer this question."
}
```

## Performance Notes

- **Chunking:** 400 tokens = ~160 words = optimal for embeddings
- **Retrieval:** Top 5 docs for knowledge, top 3 for hybrid
- **Relevance Score:** Cosine similarity ≥ 0.4 (configurable)
- **Latency:** RAG retrieval ~50-200ms, LLM inference ~1-3s

## Testing

### Test Intent Detection
```javascript
import { detectIntent } from './services/aiService.js';

console.log(detectIntent("How much did I spend?")); // "sql"
console.log(detectIntent("How to save money?")); // "knowledge"
console.log(detectIntent("I spend too much, help me")); // "hybrid"
console.log(detectIntent("What's my forecast?")); // "forecast"
console.log(detectIntent("Why did expenses increase?")); // "analysis"
```

### Test RAG Retrieval
```javascript
import { getRelevantDocs, buildRagPrompt } from './services/ragService.js';

const docs = await getRelevantDocs("How can I reduce dining costs?", 5);
const prompt = buildRagPrompt("How can I reduce dining costs?", docs);
```

## Future Enhancements

- [ ] PDF parser for automatic document ingestion
- [ ] Multi-language support for advice documents
- [ ] Fine-tuning hybrid scoring (SQL weight vs RAG weight)
- [ ] Feedback loop for document relevance scoring
- [ ] Document metadata search (topic, category filtering)
- [ ] Vector store persistence and backups
