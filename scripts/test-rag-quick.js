/**
 * Quick RAG System Status Check
 */

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';

async function main() {
  try {
    console.log('🔐 Authenticating...\n');

    const authResponse = await axios.post(`${API_BASE_URL}/auth/login`, {
      email: 'testuser@example.com',
      password: 'Test@1234',
    });

    const token = authResponse.data.token;
    console.log('✅ Authentication successful\n');

    // Test 1: Knowledge Query
    console.log('Test 1: Knowledge Query - "Save money"');
    const response1 = await axios.post(`${API_BASE_URL}/ai/ask`, {
      question: 'How to save money?',
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    console.log(`Status: ${response1.status}`);
    console.log(`Response length: ${(response1.data.answer || response1.data.response || '').length} characters`);
    console.log(`Source: ${response1.data.source}`);
    if (response1.data.answer || response1.data.response) {
      const text = response1.data.answer || response1.data.response;
      console.log(`Preview: ${text.substring(0, 100)}...\n`);
    } else {
      console.log('WARNING: Empty response\n');
    }

    // Test 2: SQL Query
    console.log('Test 2: SQL Query');
    const response2 = await axios.post(`${API_BASE_URL}/ai/ask`, {
      question: 'How much did I spend?',
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    console.log(`Status: ${response2.status}`);
    console.log(`Response length: ${(response2.data.answer || response2.data.response || '').length} characters`);
    console.log(`Source: ${response2.data.source}`);
    if (response2.data.answer || response2.data.response) {
      const text = response2.data.answer || response2.data.response;
      console.log(`Preview: ${text.substring(0, 100)}...\n`);
    } else {
      console.log('WARNING: Empty response\n');
    }

    // Test 3: Forecast
    console.log('Test 3: Forecast Query');
    const response3 = await axios.post(`${API_BASE_URL}/ai/ask`, {
      question: 'What is my forecast?',
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    console.log(`Status: ${response3.status}`);
    console.log(`Response length: ${(response3.data.answer || response3.data.response || '').length} characters`);
    console.log(`Source: ${response3.data.source}`);
    if (response3.data.answer || response3.data.response) {
      const text = response3.data.answer || response3.data.response;
      console.log(`Preview: ${text.substring(0, 100)}...\n`);
    } else {
      console.log('WARNING: Empty response\n');
    }

    console.log('✅ API is responding correctly!');
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.response?.data) {
      console.error('Response:', error.response.data);
    }
    process.exit(1);
  }
}

main();
