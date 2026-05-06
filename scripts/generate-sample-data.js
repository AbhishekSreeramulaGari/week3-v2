import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';

// Sample data templates
const categories = {
  expense: [
    'Groceries', 'Rent', 'Utilities', 'Transportation', 'Healthcare',
    'Entertainment', 'Dining', 'Shopping', 'Insurance', 'Education',
    'Fitness', 'Travel', 'Subscriptions', 'Home Maintenance', 'Pet Care'
  ],
  income: [
    'Salary', 'Freelance', 'Investment', 'Rental Income', 'Business',
    'Bonus', 'Gift', 'Refund', 'Commission', 'Side Hustle'
  ]
};

const descriptions = {
  expense: {
    Groceries: ['Weekly grocery shopping', 'Whole Foods market', 'Costco bulk buy', 'Fresh produce', 'Organic foods'],
    Rent: ['Monthly rent payment', 'Apartment lease', 'Housing payment'],
    Utilities: ['Electricity bill', 'Water bill', 'Internet service', 'Gas bill', 'Phone bill'],
    Transportation: ['Gas station', 'Uber ride', 'Metro card', 'Car maintenance', 'Parking fee'],
    Healthcare: ['Doctor visit', 'Pharmacy', 'Dental checkup', 'Health insurance', 'Lab tests'],
    Entertainment: ['Movie tickets', 'Concert', 'Streaming service', 'Gaming', 'Books'],
    Dining: ['Restaurant dinner', 'Coffee shop', 'Fast food', 'Lunch meeting', 'Takeout'],
    Shopping: ['Clothing', 'Electronics', 'Home goods', 'Online shopping', 'Gifts'],
    Insurance: ['Car insurance', 'Life insurance', 'Renters insurance', 'Health insurance premium'],
    Education: ['Course fee', 'Books', 'Online class', 'Certification', 'Training'],
    Fitness: ['Gym membership', 'Yoga class', 'Sports equipment', 'Personal trainer', 'Running gear'],
    Travel: ['Flight tickets', 'Hotel booking', 'Vacation expenses', 'Travel insurance', 'Rental car'],
    Subscriptions: ['Netflix', 'Spotify', 'Amazon Prime', 'Software subscription', 'Magazine'],
    'Home Maintenance': ['Plumbing repair', 'Cleaning service', 'Furniture', 'Appliance', 'Garden supplies'],
    'Pet Care': ['Vet visit', 'Pet food', 'Grooming', 'Pet supplies', 'Pet insurance']
  },
  income: {
    Salary: ['Monthly salary', 'Paycheck', 'Income deposit', 'Work payment'],
    Freelance: ['Client project', 'Consulting fee', 'Design work', 'Writing gig', 'Contract work'],
    Investment: ['Dividend payment', 'Stock sale', 'Interest income', 'Capital gains', 'Crypto profit'],
    'Rental Income': ['Rent received', 'Property income', 'Room rental', 'Lease payment'],
    Business: ['Business revenue', 'Sales income', 'Service payment', 'Product sale'],
    Bonus: ['Performance bonus', 'Year-end bonus', 'Achievement award', 'Incentive payment'],
    Gift: ['Birthday gift', 'Holiday gift', 'Cash gift', 'Gift from family'],
    Refund: ['Tax refund', 'Purchase refund', 'Insurance refund', 'Overpayment return'],
    Commission: ['Sales commission', 'Referral bonus', 'Affiliate income', 'Commission payment'],
    'Side Hustle': ['Part-time work', 'Gig work', 'Extra project', 'Weekend job']
  }
};

// Amount ranges by category (min, max)
const amountRanges = {
  Groceries: [30, 200],
  Rent: [1200, 2500],
  Utilities: [50, 250],
  Transportation: [10, 150],
  Healthcare: [20, 500],
  Entertainment: [10, 100],
  Dining: [15, 150],
  Shopping: [20, 500],
  Insurance: [100, 400],
  Education: [50, 1000],
  Fitness: [30, 150],
  Travel: [200, 2000],
  Subscriptions: [5, 50],
  'Home Maintenance': [50, 500],
  'Pet Care': [30, 200],
  Salary: [3000, 7000],
  Freelance: [500, 3000],
  Investment: [100, 2000],
  'Rental Income': [800, 2000],
  Business: [500, 5000],
  Bonus: [500, 3000],
  Gift: [50, 500],
  Refund: [50, 500],
  Commission: [200, 2000],
  'Side Hustle': [100, 1000]
};

// Generate random date within last N days
const randomDate = (daysAgo) => {
  const date = new Date();
  date.setDate(date.getDate() - Math.floor(Math.random() * daysAgo));
  return date.toISOString().split('T')[0];
};

// Generate random amount within range
const randomAmount = (min, max) => {
  return (Math.random() * (max - min) + min).toFixed(2);
};

// Pick random item from array
const randomItem = (array) => array[Math.floor(Math.random() * array.length)];

// Generate a single transaction
const generateTransaction = (type, daysBack = 365) => {
  const category = randomItem(categories[type]);
  const description = randomItem(descriptions[type][category]);
  const [min, max] = amountRanges[category];
  
  return {
    type,
    category,
    amount: randomAmount(min, max),
    date: randomDate(daysBack),
    description
  };
};

// Main function to generate and upload data
async function generateSampleData(options = {}) {
  const {
    name = 'Test User',
    email = 'testuser@example.com',
    password = 'Test@1234',
    expenseCount = 500,
    incomeCount = 100,
    daysBack = 365
  } = options;

  console.log('🚀 Starting sample data generation...\n');

  try {
    // Step 1: Register user
    console.log('📝 Registering user...');
    let token;
    
    try {
      const registerResponse = await axios.post(`${API_BASE_URL}/auth/register`, {
        name,
        email,
        password
      });
      token = registerResponse.data.token;
      console.log('✅ User registered successfully');
    } catch (error) {
      if (error.response?.status === 400 && error.response?.data?.error?.includes('already exists')) {
        // User exists, try to login
        console.log('ℹ️  User already exists, logging in...');
        const loginResponse = await axios.post(`${API_BASE_URL}/auth/login`, {
          email,
          password
        });
        token = loginResponse.data.token;
        console.log('✅ Logged in successfully');
      } else {
        throw error;
      }
    }

    // Step 2: Generate expenses
    console.log(`\n💸 Generating ${expenseCount} expense transactions...`);
    const expenses = Array.from({ length: expenseCount }, () => 
      generateTransaction('expense', daysBack)
    );

    // Step 3: Generate income
    console.log(`💰 Generating ${incomeCount} income transactions...`);
    const incomes = Array.from({ length: incomeCount }, () => 
      generateTransaction('income', daysBack)
    );

    // Combine and sort by date
    const allTransactions = [...expenses, ...incomes].sort((a, b) => 
      new Date(a.date) - new Date(b.date)
    );

    console.log(`📊 Total transactions: ${allTransactions.length}`);

    // Step 4: Upload transactions in batches
    console.log('\n📤 Uploading transactions...');
    const batchSize = 50;
    let uploaded = 0;
    let failed = 0;

    for (let i = 0; i < allTransactions.length; i += batchSize) {
      const batch = allTransactions.slice(i, i + batchSize);
      
      for (const transaction of batch) {
        try {
          await axios.post(
            `${API_BASE_URL}/transactions`,
            transaction,
            {
              headers: { Authorization: `Bearer ${token}` }
            }
          );
          uploaded++;
          
          // Progress indicator
          if (uploaded % 50 === 0) {
            console.log(`  ✓ Uploaded ${uploaded}/${allTransactions.length} transactions`);
          }
        } catch (error) {
          failed++;
          if (failed <= 5) {
            console.error(`  ✗ Failed to upload transaction: ${error.message}`);
          }
        }
      }
      
      // Small delay between batches to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log(`\n✅ Upload complete!`);
    console.log(`   Successfully uploaded: ${uploaded}`);
    console.log(`   Failed: ${failed}`);

    // Step 5: Generate summary statistics
    console.log('\n📈 Summary Statistics:');
    const totalIncome = allTransactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);
    
    const totalExpenses = allTransactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + parseFloat(t.amount), 0);

    console.log(`   Total Income: $${totalIncome.toFixed(2)}`);
    console.log(`   Total Expenses: $${totalExpenses.toFixed(2)}`);
    console.log(`   Net: $${(totalIncome - totalExpenses).toFixed(2)}`);
    console.log(`   Date Range: ${allTransactions[0].date} to ${allTransactions[allTransactions.length - 1].date}`);

    console.log('\n🎉 Sample data generation completed successfully!');
    console.log(`\nYou can now login with:`);
    console.log(`   Email: ${email}`);
    console.log(`   Password: ${password}`);

  } catch (error) {
    console.error('\n❌ Error generating sample data:', error.message);
    if (error.response) {
      console.error('Response:', error.response.data);
    }
    process.exit(1);
  }
}

// Parse command line arguments
const args = process.argv.slice(2);
const options = {};

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--expenses' && args[i + 1]) {
    options.expenseCount = parseInt(args[i + 1]);
  } else if (args[i] === '--income' && args[i + 1]) {
    options.incomeCount = parseInt(args[i + 1]);
  } else if (args[i] === '--days' && args[i + 1]) {
    options.daysBack = parseInt(args[i + 1]);
  } else if (args[i] === '--email' && args[i + 1]) {
    options.email = args[i + 1];
  } else if (args[i] === '--password' && args[i + 1]) {
    options.password = args[i + 1];
  } else if (args[i] === '--help') {
    console.log(`
Sample Data Generator for Cash Flow Forecast Assistant

Usage: node generate-sample-data.js [options]

Options:
  --expenses <number>   Number of expense transactions (default: 500)
  --income <number>     Number of income transactions (default: 100)
  --days <number>       Generate data for last N days (default: 365)
  --email <email>       User email (default: testuser@example.com)
  --password <pass>     User password (default: Test@1234)
  --help                Show this help message

Examples:
  node generate-sample-data.js
  node generate-sample-data.js --expenses 1000 --income 200 --days 730
  node generate-sample-data.js --email myuser@test.com --password MyPass@123
    `);
    process.exit(0);
  }
}

// Run the generator
generateSampleData(options);
