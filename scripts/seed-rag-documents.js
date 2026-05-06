/**
 * Bootstrap RAG System with Sample Financial Advice Documents
 * 
 * Usage: node scripts/seed-rag-documents.js
 * 
 * This script initializes ChromaDB with practical financial advice documents
 * that will be retrieved and used for knowledge-based queries.
 */

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';

const FINANCIAL_ADVICE_DOCUMENTS = [
  {
    text: `Saving Money Strategies: Start by creating a budget and tracking your expenses. The 50/30/20 rule is a proven method: allocate 50% of your income to needs (housing, food, utilities), 30% to wants (entertainment, dining), and 20% to savings and debt repayment. Begin with saving just 10% of your income, then increase it gradually as you adjust to living on less.`,
    source: 'saving_guide.pdf',
    topic: 'savings',
    category: 'advice',
  },
  {
    text: `Reduce Dining Out Costs: The average person spends $200-300 monthly on restaurants and takeout. Cooking at home is 60% cheaper and healthier. Strategy: Plan 5 meals per week at home, meal prep on Sundays, and set a dining budget of $50-75/week. Use apps like Mint or YNAB to track restaurant spending. Start with 2 home meals per week and build from there.`,
    source: 'spending_reduction.pdf',
    topic: 'dining',
    category: 'advice',
  },
  {
    text: `Emergency Fund Best Practices: Build an emergency fund of 3-6 months of living expenses in a separate savings account. This protects you from unexpected costs like medical bills or car repairs. Start small: save $1,000 first (covers most emergencies), then build to 1 month's expenses, then 3-6 months. Add 10% of each paycheck automatically. Keep funds in a high-yield savings account (4-5% APY) earning interest while remaining accessible.`,
    source: 'emergency_fund.pdf',
    topic: 'emergency_fund',
    category: 'advice',
  },
  {
    text: `Grocery Shopping on a Budget: Reduce grocery costs by 30-40% with smart strategies: 1) Make a list before shopping and stick to it, 2) Buy store brands (80% cheaper than name brands), 3) Use coupons and cashback apps, 4) Buy in bulk for staples, 5) Avoid shopping when hungry, 6) Compare unit prices, 7) Buy seasonal produce, 8) Limit convenience foods. Average family can save $200-400/month with these tactics.`,
    source: 'grocery_guide.pdf',
    topic: 'groceries',
    category: 'advice',
  },
  {
    text: `Transportation Cost Reduction: Transportation is often the second-largest expense. Cut costs by: 1) Using public transit (saves $100-200/month vs owning a car), 2) Carpooling or rideshare splitting, 3) Walking or biking for short trips, 4) Maintaining your car regularly (prevents expensive repairs), 5) Shopping insurance rates annually (save $300+/year), 6) Combining errands into one trip. Track gas and maintenance in an app to find patterns.`,
    source: 'transportation_guide.pdf',
    topic: 'transportation',
    category: 'advice',
  },
  {
    text: `Debt Payoff Strategies: Two effective methods: 1) Debt Snowball - pay smallest debts first for psychological wins, 2) Debt Avalanche - pay highest interest debts first to save money. For either method: automate minimum payments, add extra funds to target debt, don't accumulate new debt, increase income if possible. Average person saves $3,000-7,000/year by optimizing debt payoff vs minimum payments.`,
    source: 'debt_payoff.pdf',
    topic: 'debt',
    category: 'advice',
  },
  {
    text: `Credit Card Best Practices: Maximize benefits while avoiding debt: 1) Pay full balance monthly to avoid 18-24% interest charges, 2) Choose cards with rewards matching your spending (2-5% cashback), 3) Keep utilization below 30% of limit to maintain good credit score, 4) Use sign-up bonuses (worth $200-500), 5) Avoid annual fees, 6) Set up autopay to never miss payments. Monitor credit score at least quarterly.`,
    source: 'credit_guide.pdf',
    topic: 'credit',
    category: 'advice',
  },
  {
    text: `Subscription Audit and Management: The average person has 8-10 subscriptions totaling $100-200/month that go unused. Strategy: 1) List all subscriptions and their costs, 2) Rate each by usage (daily, weekly, monthly, never), 3) Cancel 'never' and 'monthly' subscriptions, 4) Downgrade plans, 5) Use family sharing options, 6) Set calendar reminders for annual subscriptions, 7) Negotiate for student/senior discounts. Potential savings: $50-150/month for average person.`,
    source: 'subscriptions_audit.pdf',
    topic: 'subscriptions',
    category: 'advice',
  },
  {
    text: `Investing for Beginners: Start simple with low-cost index funds (S&P 500 index): 1) Diversify: 60% stocks, 30% bonds, 10% cash, 2) Start with $100-500 and invest regularly, 3) Use tax-advantaged accounts (401k, IRA), 4) Avoid day trading and individual stocks initially, 5) Rebalance annually, 6) Keep fees under 0.5%. Time in market beats timing the market. Average long-term return: 7-10% annually for diversified portfolio.`,
    source: 'investing_basics.pdf',
    topic: 'investing',
    category: 'advice',
  },
  {
    text: `Side Hustle and Income Growth: Increase savings by growing income: 1) Freelance skills (writing, coding, design) on Fiverr/Upwork, 2) Sell items online (Amazon, eBay), 3) Gig economy (DoorDash, TaskRabbit), 4) Tutoring or teaching, 5) Pet sitting or house sitting, 6) Affiliate marketing. Realistic earnings: $100-500/month part-time, $1,000-3,000 if committed. Best strategy: Pick skill-based side hustle that compounds (learning and growing income).`,
    source: 'income_growth.pdf',
    topic: 'income',
    category: 'advice',
  },
  {
    text: `Utility Cost Reduction: Cut utility bills by 15-30%: 1) LED bulbs use 75% less energy, 2) Programmable thermostat saves $100-200/year, 3) Weatherize doors/windows, 4) Unplug phantom loads (chargers, electronics), 5) Run full loads of laundry/dishes, 6) Use cold water for laundry, 7) Shop energy providers (deregulated markets). Monitor usage with smart meters. Average savings: $50-100/month or $600-1,200/year.`,
    source: 'utilities_guide.pdf',
    topic: 'utilities',
    category: 'advice',
  },
  {
    text: `Healthcare Cost Management: Medical expenses are unpredictable but manageable: 1) Know your plan (deductible, copay, coinsurance), 2) Use preventive care (covered at 100%), 3) Use generic medications (60% cheaper), 4) Get second opinions for major procedures, 5) Use telemedicine ($30-50 vs $100+ office visits), 6) Negotiate bills (hospitals often reduce bills by 20-40%), 7) Check pharmacy prices (can vary 300% between pharmacies). Savings potential: $1,000-3,000/year.`,
    source: 'healthcare_guide.pdf',
    topic: 'healthcare',
    category: 'advice',
  },
];

async function seedRagDocuments(token) {
  try {
    console.log('🚀 Seeding RAG documents...\n');

    const response = await axios.post(`${API_BASE_URL}/ai/rag/documents`, {
      documents: FINANCIAL_ADVICE_DOCUMENTS,
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    console.log('✅ RAG documents seeded successfully!');
    console.log(`📊 Added ${response.data.count} documents to knowledge base\n`);

    console.log('📚 Indexed Topics:');
    const topics = new Set(FINANCIAL_ADVICE_DOCUMENTS.map((doc) => doc.topic));
    topics.forEach((topic) => {
      const count = FINANCIAL_ADVICE_DOCUMENTS.filter((doc) => doc.topic === topic).length;
      console.log(`   - ${topic} (${count} documents)`);
    });

    console.log('\n✔️ RAG system is ready for queries!');
    console.log('Try asking: "How can I save money?" or "How to reduce dining costs?"');

    return true;
  } catch (error) {
    console.error('❌ Failed to seed RAG documents:', error.message);
    if (error.response) {
      console.error('Response:', error.response.data);
    }
    return false;
  }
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

    await seedRagDocuments(token);
  } catch (error) {
    console.error('❌ Authentication failed:', error.message);
    console.error('\nPlease ensure:');
    console.error('1. Server is running on port 5000');
    console.error('2. User exists with email:', email);
    console.error('3. Password is correct');
    console.error('\nOr set environment variables:');
    console.error('   TEST_EMAIL=your@email.com');
    console.error('   TEST_PASSWORD=yourpassword');
    process.exit(1);
  }
}

main();
