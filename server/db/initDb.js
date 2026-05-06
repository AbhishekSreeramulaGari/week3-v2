import { query } from './postgres.js';
import { logger } from '../utils/logger.js';

export const ensureDatabaseObjects = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS budgets (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category VARCHAR(100) NOT NULL,
      monthly_limit DECIMAL(12, 2) NOT NULL CHECK (monthly_limit > 0),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, category)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS goals (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      goal_type VARCHAR(40) NOT NULL CHECK (goal_type IN ('emergency_fund', 'debt_payoff', 'vacation')),
      target_amount DECIMAL(12, 2) NOT NULL CHECK (target_amount > 0),
      current_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
      target_date DATE,
      status VARCHAR(20) NOT NULL DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      integrations JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await query('ALTER TABLE transactions ADD COLUMN IF NOT EXISTS merchant VARCHAR(150)');

  await query('CREATE INDEX IF NOT EXISTS idx_budgets_user_id ON budgets(user_id)');
  await query('CREATE INDEX IF NOT EXISTS idx_goals_user_id ON goals(user_id)');
  await query('CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id)');
  await query('CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date)');
  await query('CREATE INDEX IF NOT EXISTS idx_transactions_user_category ON transactions(user_id, category)');

  logger.info('Database objects verified');
};

export default { ensureDatabaseObjects };
