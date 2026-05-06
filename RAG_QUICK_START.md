**RAG System Quick Reference & Testing Guide**

## Overview
The RAG (Retrieval-Augmented Generation) system now routes user questions intelligently across 7 intent types:
- **SQL** - Transaction queries ("How much did I spend on...?")
- **Knowledge** - Financial advice ("How to save money?")
- **Hybrid** - Data + Advice combined ("I spend too much, help me reduce")
- **Forecast** - Spending predictions ("What's my forecast?")
- **Analysis** - Comparisons ("Why did expenses increase?")
- **Budget** - Allocation guidance ("Set a budget for groceries")
- **Chat** - General conversation (anything else)

---

## Getting Started

### 1. Seed the RAG Database
Before testing, populate ChromaDB with financial advice documents:

```bash
cd c:\code\week3 v2
node scripts/seed-rag-documents.js
```

Expected output:
```
✅ RAG documents seeded successfully!
📊 Added 12 documents to knowledge base

📚 Indexed Topics:
   - savings (1 documents)
   - dining (1 documents)
   - emergency_fund (1 documents)
   - groceries (1 documents)
   - transportation (1 documents)
   - debt (1 documents)
   - credit (1 documents)
   - subscriptions (1 documents)
   - investing (1 documents)
   - income (1 documents)
   - utilities (1 documents)
   - healthcare (1 documents)

✔️ RAG system is ready for queries!
```

### 2. Run Integration Tests
Test all 7 intent types with automated validation:

```bash
node scripts/test-rag-intents.js
```

Expected output:
```
🧪 RAG Intent Routing Tests

📋 Test: SQL Intent - Transaction Total
   ✅ PASSED

📋 Test: Knowledge Intent - General Advice
   ✅ PASSED

...

📊 Results: 12/12 tests passed
✨ All tests passed! RAG system is working correctly.
```

---

## Manual API Testing

### Test 1: SQL Intent (Transaction Query)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How much did I spend on groceries last month?"}'
```

**Expected Response:**
```json
{
  "response": "You spent $XXX.XX on groceries across X transactions in the last month",
  "source": "sql"
}
```

**Key Pattern:** `$` amount, category mentioned, transaction count

---

### Test 2: Knowledge Intent (Advice Query)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How can I save money effectively?"}'
```

**Expected Response:**
```json
{
  "response": "To save money effectively, use the 50/30/20 rule... [Source 1] ...",
  "source": "rag"
}
```

**Key Pattern:** Contains "[Source X]" attribution, references budget rules or strategies

---

### Test 3: Hybrid Intent (Data + Advice)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "I spend too much on food. How can I reduce it?"}'
```

**Expected Response:**
```json
{
  "response": "Your food spending data: $XXX.XX across X transactions... \n\nHere's advice... [Source 1] Cooking at home ...",
  "source": "hybrid"
}
```

**Key Pattern:** Contains both spending data AND advice with source attribution

---

### Test 4: Forecast Intent (Prediction)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What is my forecast?"}'
```

**Expected Response:**
```json
{
  "response": "Based on your spending patterns, your projected balance for next month is approximately $XXX.XX",
  "source": "forecast"
}
```

**Key Pattern:** Contains "forecast", "projected", or "balance" - NOT specific transaction categories

---

### Test 5: Analysis Intent (Comparison)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "Why have my expenses increased?"}'
```

**Expected Response:**
```json
{
  "response": "Your spending increased compared to previous period. Category breakdown: ... Biggest increase: ... (+%)",
  "source": "sql"
}
```

**Key Pattern:** "increased", "compared", percentage changes

---

### Test 6: Budget Intent (Allocation Guidance)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How much should I spend on groceries?"}'
```

**Expected Response:**
```json
{
  "response": "Based on the 50/30/20 budget rule... For groceries specifically... [Source 1]",
  "source": "rag"
}
```

**Key Pattern:** Budget percentages, allocation recommendations, source attribution

---

### Test 7: Chat Intent (Conversation)
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What features do you have?"}'
```

**Expected Response:**
```json
{
  "response": "I can help you with transaction tracking, spending analysis, budget planning, financial forecasting, and provide advice on saving and money management...",
  "source": "chat"
}
```

**Key Pattern:** General feature overview, conversational tone

---

## Document Upload API

### Upload Financial Advice Documents
**Request:**
```bash
curl -X POST http://localhost:5000/api/ai/rag/documents \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "documents": [
      {
        "text": "To reduce credit card interest, pay more than the minimum amount each month. Focus on highest APR cards first...",
        "source": "credit_optimization.pdf",
        "topic": "debt"
      }
    ]
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Successfully added 1 documents to knowledge base",
  "count": 1
}
```

**Notes:**
- Documents are automatically chunked into 400-token segments
- Each chunk is embedded and stored in ChromaDB
- Metadata (source, topic) enables filtering and attribution

---

## Intent Detection Rules

The system uses pattern matching to classify queries:

### SQL Intent Triggers:
- Keywords: "how much", "spent", "expense", "spend", "cost"
- Category keywords: "groceries", "food", "dining", "entertainment", etc.
- Examples: "How much did I spend on food?" → SQL

### Forecast Intent Triggers:
- Keywords: "forecast", "predict", "trend", "projection"
- Examples: "What is my forecast?" → Forecast

### Knowledge Intent Triggers:
- Keywords: "how to", "tips", "advice", "strategies", "ways to"
- Examples: "How to save money?" → Knowledge

### Analysis Intent Triggers:
- Keywords: "why", "increase", "decrease", "comparison", "change"
- Examples: "Why did expenses go up?" → Analysis

### Budget Intent Triggers:
- Keywords: "budget", "allocate", "spending limit", "how much should"
- Examples: "Set budget for groceries" → Budget

### Hybrid Intent Triggers:
- Combination of KNOWLEDGE terms + SQL context (data + advice)
- Examples: "I spend too much on food, help me reduce" → Hybrid

### Chat Intent (Fallback):
- Anything not matching above patterns
- Examples: "Tell me about features" → Chat

---

## Common Issues & Solutions

### Issue: Knowledge query returns SQL results instead of advice
**Cause:** Query doesn't match KNOWLEDGE_INTENT_TERMS
**Solution:** Rephrase with "how to", "advice", "tips"
- ❌ "Reduce my spending" → Detected as SQL (no how/tips keywords)
- ✅ "How can I reduce spending?" → Detected as knowledge

### Issue: Hybrid query returns only SQL, missing advice
**Cause:** No relevant documents found in RAG collection
**Solution:** Ensure documents were seeded with `seed-rag-documents.js`
```bash
node scripts/seed-rag-documents.js
```

### Issue: Forecast query returns previous SQL answer
**Cause:** Intent routing bug in agentController (should be fixed)
**Solution:** Test with explicit forecast keywords
- ✅ "What's my forecast?" → Uses forecast service
- ✅ "Show my spending projection" → Uses forecast service

### Issue: ChromaDB collection is empty
**Cause:** First-time setup, no documents indexed yet
**Solution:** Run seeding script FIRST:
```bash
node scripts/seed-rag-documents.js
```

### Issue: Relevance filter too strict (no results)
**Cause:** MIN_RELEVANCE_SCORE = 0.4 may be too high for some queries
**Solution:** Lower threshold in `ragService.js` to 0.3:
```javascript
const MIN_RELEVANCE_SCORE = 0.3;  // Changed from 0.4
```

---

## Architecture Diagram

```
User Question
    ↓
detectIntent()
    ↓
    ├─ SQL? → executeSqlPlan() → transactions table
    │
    ├─ Forecast? → generateForecast() → balance prediction
    │
    ├─ Knowledge? → getRelevantDocs() → ChromaDB
    │              → buildRagPrompt() → Source-only advice
    │              → callRagLLM() → AI response with attribution
    │
    ├─ Hybrid? → executeSqlPlan() + getRelevantDocs()
    │           → Combine data + advice responses
    │
    ├─ Analysis? → executeSqlPlan() → Trend comparison
    │
    ├─ Budget? → getRelevantDocs() → Budget advice
    │           (with fallback to 50/30/20 rule)
    │
    └─ Chat? → LLM chat fallback
    ↓
Response with source attribution
```

---

## Performance Notes

**ChromaDB Retrieval:**
- Typical latency: 50-200ms per query
- Indexes ~12 documents × 5-10 chunks = 60-120 vectors
- Cosine similarity search is near-instant at this scale

**LLM Response Time:**
- SQL query execution: 200-500ms
- RAG prompt building: 10ms
- OpenAI API call: 1-3 seconds
- Total response: 2-4 seconds typical

**Optimization Tips:**
- Batch similar queries for caching benefits
- Keep documents focused (12 topics is good baseline)
- Monitor ChromaDB size (re-seed if collection grows >1000 docs)

---

## Next Steps

1. ✅ Seed documents: `node scripts/seed-rag-documents.js`
2. ✅ Run integration tests: `node scripts/test-rag-intents.js`
3. 🔄 Test each intent type manually (see Testing section)
4. 📈 Monitor response quality and refine document index
5. 🚀 Deploy to production with persistent ChromaDB

---

**Questions?** Check RAG_IMPLEMENTATION.md for technical details.
