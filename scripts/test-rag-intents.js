/**
 * RAG System Integration Tests
 * 
 * Tests all intent types and their corresponding routing paths
 * Usage: node scripts/test-rag-intents.js
 * 
 * This validates that:
 * 1. SQL queries execute and return transaction data
 * 2. Knowledge queries retrieve from RAG and use source documents
 * 3. Hybrid queries combine SQL + RAG responses
 * 4. Forecast queries return predictions without SQL bleed
 * 5. Analysis queries do comparisons
 * 6. Budget queries provide allocation advice
 * 7. Chat queries fall back to LLM
 */

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';

// Test cases organized by intent type
const TEST_CASES = [
  {
    name: 'SQL Intent - Transaction Total',
    intent: 'sql',
    query: 'How much did I spend on groceries last month?',
    description: 'Should execute SQL query against transactions table',
    expectedPatterns: ['\\$', 'groceries', 'transactions'],
  },
  {
    name: 'SQL Intent - Category Breakdown',
    intent: 'sql',
    query: 'What were my top spending categories?',
    description: 'Should return category breakdown from SQL',
    expectedPatterns: ['category', 'spent', '\\$'],
  },
  {
    name: 'Knowledge Intent - General Advice',
    intent: 'knowledge',
    query: 'How can I save money effectively?',
    description: 'Should retrieve from RAG documents about saving',
    expectedPatterns: ['save', '50/30/20', 'Source'],
  },
  {
    name: 'Knowledge Intent - Budget Help',
    intent: 'knowledge',
    query: 'Tips for reducing dining out expenses',
    description: 'Should retrieve advice from dining cost reduction document',
    expectedPatterns: ['dining', 'cook', 'budget', 'Source'],
  },
  {
    name: 'Hybrid Intent - Data + Advice',
    intent: 'hybrid',
    query: 'I spend too much on food. How can I reduce it?',
    description: 'Should query spending AND retrieve saving advice',
    expectedPatterns: ['spend', 'advice', '\\$'],
  },
  {
    name: 'Hybrid Intent - Spending Optimization',
    intent: 'hybrid',
    query: 'My groceries are expensive. What should I do?',
    description: 'Should show current spending + cost reduction strategies',
    expectedPatterns: ['spending', 'groceries', 'advice|tip|reduce'],
  },
  {
    name: 'Forecast Intent - Simple Question',
    intent: 'forecast',
    query: 'What is my forecast?',
    description: 'Should generate forecast prediction (NOT return prior SQL)',
    expectedPatterns: ['forecast', 'month', 'balance'],
    shouldNotContain: ['groceries', 'dining'],
  },
  {
    name: 'Forecast Intent - Explicit Forecast',
    intent: 'forecast',
    query: 'Show me my financial forecast for next quarter',
    description: 'Should predict future balance/spending',
    expectedPatterns: ['forecast', 'trend', 'project'],
  },
  {
    name: 'Analysis Intent - Why Question',
    intent: 'analysis',
    query: 'Why have my expenses increased?',
    description: 'Should do trend analysis on spending',
    expectedPatterns: ['trend', 'compared', 'change'],
  },
  {
    name: 'Budget Intent - Allocation Question',
    intent: 'budget',
    query: 'How much should I spend on groceries?',
    description: 'Should provide budget allocation advice',
    expectedPatterns: ['budget', 'allocate', 'recommend'],
  },
  {
    name: 'Budget Intent - Set Budget',
    intent: 'budget',
    query: 'Help me set a weekly dining budget',
    description: 'Should provide budgeting guidance',
    expectedPatterns: ['budget', '\\$', 'recommend'],
  },
  {
    name: 'Chat Intent - General Question',
    intent: 'chat',
    query: 'Tell me about your features',
    description: 'Should respond with general LLM chat',
    expectedPatterns: ['help', 'spending|forecast|insight'],
  },
];

async function testIntent(token, testCase) {
  try {
    console.log(`\n📋 Test: ${testCase.name}`);
    console.log(`   Query: "${testCase.query}"`);
    console.log(`   Expected Intent: ${testCase.intent}`);
    console.log(`   Description: ${testCase.description}`);

    const response = await axios.post(`${API_BASE_URL}/ai/ask`, {
      question: testCase.query,
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const responseText = response.data.answer || response.data.response || '';
    const detectedSource = response.data.source || 'unknown';

    // Check expected patterns
    let allPatternsFound = true;
    const missingPatterns = [];

    for (const pattern of testCase.expectedPatterns) {
      const regex = new RegExp(pattern, 'i');
      if (!regex.test(responseText)) {
        allPatternsFound = false;
        missingPatterns.push(pattern);
      }
    }

    // Check excluded patterns
    let hasExcludedPatterns = false;
    const foundExcluded = [];

    if (testCase.shouldNotContain) {
      for (const pattern of testCase.shouldNotContain) {
        const regex = new RegExp(pattern, 'i');
        if (regex.test(responseText)) {
          hasExcludedPatterns = true;
          foundExcluded.push(pattern);
        }
      }
    }

    // Verdict
    const patternsPass = allPatternsFound || !testCase.expectedPatterns.length;
    const excludedPass = !hasExcludedPatterns;
    const passed = patternsPass && excludedPass;

    if (passed) {
      console.log(`   ✅ PASSED`);
      if (detectedSource !== 'unknown') {
        console.log(`   📊 Source: ${detectedSource}`);
      }
    } else {
      console.log(`   ❌ FAILED`);
      if (!patternsPass) {
        console.log(`   ⚠️  Missing patterns: ${missingPatterns.join(', ')}`);
      }
      if (!excludedPass) {
        console.log(`   ⚠️  Should not contain: ${foundExcluded.join(', ')}`);
      }
    }

    // Show response preview
    const preview = responseText.substring(0, 150).replace(/\n/g, ' ');
    console.log(`   📝 Response: ${preview}...`);

    return passed;
  } catch (error) {
    console.log(`   ❌ ERROR: ${error.message}`);
    if (error.response?.data?.error) {
      console.log(`   Details: ${error.response.data.error}`);
    }
    return false;
  }
}

async function runAllTests(token) {
  console.log('\n🧪 RAG Intent Routing Tests\n');
  console.log('=' .repeat(60));

  let passedCount = 0;
  let totalCount = 0;

  for (const testCase of TEST_CASES) {
    const passed = await testIntent(token, testCase);
    totalCount++;
    if (passed) passedCount++;

    // Small delay between tests
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.log('\n' + '='.repeat(60));
  console.log(`\n📊 Results: ${passedCount}/${totalCount} tests passed`);

  if (passedCount === totalCount) {
    console.log('✨ All tests passed! RAG system is working correctly.');
  } else {
    console.log(
      `⚠️  ${totalCount - passedCount} test(s) failed. Review routing logic and data.`,
    );
  }

  return passedCount === totalCount;
}

async function main() {
  const email = process.env.TEST_EMAIL || 'testuser@example.com';
  const password = process.env.TEST_PASSWORD || 'Test@1234';

  try {
    console.log('🔐 Authenticating...\n');

    const authResponse = await axios.post(`${API_BASE_URL}/auth/login`, {
      email,
      password,
    });

    const token = authResponse.data.token;
    console.log('✅ Authentication successful\n');

    const allPassed = await runAllTests(token);
    process.exit(allPassed ? 0 : 1);
  } catch (error) {
    console.error('❌ Authentication failed:', error.message);
    console.error('\nPlease ensure:');
    console.error('1. Server is running on port 5000');
    console.error('2. User exists with email:', email);
    console.error('3. Password is correct');
    process.exit(1);
  }
}

main();
