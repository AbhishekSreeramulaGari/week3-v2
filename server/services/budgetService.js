import { query } from '../db/postgres.js';
import { fetchRows } from '../db/queryUtils.js';

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

export const createBudget = async (userId, category, monthlyLimit) => {
  const result = await query(
    `INSERT INTO budgets (user_id, category, monthly_limit)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, category)
     DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit
     RETURNING *`,
    [userId, category, monthlyLimit]
  );

  return result.rows[0];
};

export const getBudgets = async (userId) => {
  const rows = await fetchRows(
    `SELECT id, category, monthly_limit, created_at
     FROM budgets
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    monthly_limit: round(row.monthly_limit),
    created_at: row.created_at,
  }));
};

export const getBudgetStatus = async (userId) => {
  const rows = await fetchRows(
    `SELECT
      b.id,
      b.category,
      b.monthly_limit,
      COALESCE(SUM(t.amount), 0) AS spent_this_month
     FROM budgets b
     LEFT JOIN transactions t
       ON t.user_id = b.user_id
      AND t.category = b.category
      AND t.type = 'expense'
      AND t.date >= date_trunc('month', CURRENT_DATE)
      AND t.date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
     WHERE b.user_id = $1
     GROUP BY b.id, b.category, b.monthly_limit
     ORDER BY b.category ASC`,
    [userId]
  );

  return rows.map((row) => {
    const monthlyLimit = Number(row.monthly_limit || 0);
    const spent = Number(row.spent_this_month || 0);
    const percentageUsed = monthlyLimit > 0 ? (spent / monthlyLimit) * 100 : 0;

    return {
      id: row.id,
      category: row.category,
      monthly_limit: round(monthlyLimit),
      spent_this_month: round(spent),
      remaining_budget: round(Math.max(0, monthlyLimit - spent)),
      percentage_used: round(percentageUsed),
      warning: percentageUsed >= 80,
    };
  });
};

export const getBudgetOverview = async (userId) => {
  const status = await getBudgetStatus(userId);

  const totals = status.reduce(
    (acc, item) => {
      acc.totalLimit += Number(item.monthly_limit || 0);
      acc.totalSpent += Number(item.spent_this_month || 0);
      if (Number(item.warning)) {
        acc.warningCount += 1;
      }
      return acc;
    },
    { totalLimit: 0, totalSpent: 0, warningCount: 0 }
  );

  const totalCategories = status.length;
  const percentageUsed = totals.totalLimit > 0
    ? (totals.totalSpent / totals.totalLimit) * 100
    : 0;

  return {
    totalCategories,
    warningCategories: totals.warningCount,
    totalLimit: round(totals.totalLimit),
    totalSpent: round(totals.totalSpent),
    remaining: round(Math.max(0, totals.totalLimit - totals.totalSpent)),
    percentageUsed: round(percentageUsed),
  };
};

export default {
  createBudget,
  getBudgets,
  getBudgetStatus,
  getBudgetOverview,
};
