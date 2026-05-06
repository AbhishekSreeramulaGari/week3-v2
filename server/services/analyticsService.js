import { query } from '../db/postgres.js';

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const stdDev = (values) => {
  if (!values.length) return 0;
  const mean = values.reduce((acc, value) => acc + value, 0) / values.length;
  const variance = values.reduce((acc, value) => acc + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
};

export const getCurrentTotals = async (userId) => {
  const result = await query(
    `SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS current_balance,
      COUNT(*) AS total_transactions
    FROM transactions
    WHERE user_id = $1`,
    [userId]
  );

  const row = result.rows[0] || {};
  const totalIncome = Number(row.total_income || 0);
  const totalExpenses = Number(row.total_expenses || 0);
  const currentBalance = Number(row.current_balance || 0);
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0;

  return {
    totalIncome: round(totalIncome),
    totalExpenses: round(totalExpenses),
    currentBalance: round(currentBalance),
    totalTransactions: Number(row.total_transactions || 0),
    savingsRate: round(savingsRate),
  };
};

export const getMonthlyMetricsForAI = async (userId) => {
  const result = await query(
    `WITH monthly AS (
      SELECT
        date_trunc('month', date) AS month_start,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
      FROM transactions
      WHERE user_id = $1
      GROUP BY date_trunc('month', date)
    )
    SELECT
      TO_CHAR(month_start, 'YYYY-MM') AS month,
      income,
      expenses
    FROM monthly
    ORDER BY month_start DESC
    LIMIT 2`,
    [userId]
  );

  const [current = { income: 0, expenses: 0 }, previous = { income: 0, expenses: 0 }] = result.rows;
  const currentIncome = Number(current.income || 0);
  const currentExpenses = Number(current.expenses || 0);
  const previousExpenses = Number(previous.expenses || 0);
  const spendingGrowth = previousExpenses > 0
    ? ((currentExpenses - previousExpenses) / previousExpenses) * 100
    : 0;

  const topCategoriesResult = await query(
    `SELECT category, COALESCE(SUM(amount), 0) AS total
     FROM transactions
     WHERE user_id = $1
       AND type = 'expense'
       AND date >= date_trunc('month', CURRENT_DATE)
     GROUP BY category
     ORDER BY total DESC
     LIMIT 5`,
    [userId]
  );

  const savingsRate = currentIncome > 0
    ? ((currentIncome - currentExpenses) / currentIncome) * 100
    : 0;

  return {
    month: current.month || new Date().toISOString().slice(0, 7),
    monthlyIncome: round(currentIncome),
    monthlyExpenses: round(currentExpenses),
    topCategories: topCategoriesResult.rows.map((row) => ({
      category: row.category,
      total: round(row.total),
    })),
    savingsRate: round(savingsRate),
    spendingGrowthVsLastMonth: round(spendingGrowth),
  };
};

export const getCategoryBreakdown = async (userId) => {
  const result = await query(
    `SELECT category, COALESCE(SUM(amount), 0) AS total
     FROM transactions
     WHERE user_id = $1 AND type = 'expense'
     GROUP BY category
     ORDER BY total DESC
     LIMIT 8`,
    [userId]
  );

  return result.rows.map((row) => ({
    name: row.category,
    value: round(row.total),
  }));
};

export const getMonthlySpendingTrend = async (userId) => {
  const result = await query(
    `SELECT
      TO_CHAR(date_trunc('month', date), 'YYYY-MM') AS month,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
     FROM transactions
     WHERE user_id = $1
     GROUP BY date_trunc('month', date)
     ORDER BY date_trunc('month', date) ASC
     LIMIT 12`,
    [userId]
  );

  return result.rows.map((row) => {
    const income = Number(row.income || 0);
    const expenses = Number(row.expenses || 0);
    return {
      month: row.month,
      income: round(income),
      expenses: round(expenses),
      savings: round(income - expenses),
    };
  });
};

export const getWeeklySpend = async (userId) => {
  const result = await query(
    `SELECT COALESCE(SUM(amount), 0) AS weekly_total
     FROM transactions
     WHERE user_id = $1
       AND type = 'expense'
       AND date >= CURRENT_DATE - INTERVAL '28 days'`,
    [userId]
  );

  const total = Number(result.rows[0]?.weekly_total || 0);
  return round(total / 4);
};

export const getAnomalies = async (userId) => {
  const result = await query(
    `SELECT date, category, amount
     FROM transactions
     WHERE user_id = $1 AND type = 'expense'
     ORDER BY date DESC
     LIMIT 365`,
    [userId]
  );

  const expenses = result.rows.map((row) => ({
    date: row.date,
    category: row.category,
    amount: Number(row.amount || 0),
  }));

  if (expenses.length < 10) {
    return [];
  }

  const amounts = expenses.map((item) => item.amount);
  const mean = amounts.reduce((acc, value) => acc + value, 0) / amounts.length;
  const deviation = stdDev(amounts);
  const threshold = mean + 2 * deviation;

  return expenses
    .filter((item) => item.amount > threshold)
    .map((item) => ({
      date: item.date,
      category: item.category,
      amount: round(item.amount),
      expected_range: `0 - ${round(threshold)}`,
      anomaly_score: deviation > 0 ? round((item.amount - mean) / deviation) : 0,
    }))
    .slice(0, 20);
};

export const getRiskLevel = (currentBalance, totalExpenses) => {
  const monthlyExpenseEstimate = totalExpenses / 12;
  if (currentBalance < monthlyExpenseEstimate * 3) return 'high';
  if (currentBalance < monthlyExpenseEstimate * 6) return 'medium';
  return 'low';
};

export const getDashboardMetrics = async (userId) => {
  const [totals, weeklySpend, anomalies] = await Promise.all([
    getCurrentTotals(userId),
    getWeeklySpend(userId),
    getAnomalies(userId),
  ]);

  return {
    ...totals,
    weeklySpend,
    riskLevel: getRiskLevel(totals.currentBalance, totals.totalExpenses),
    anomalyCount: anomalies.length,
  };
};

export const getRunwayAndSafety = async (userId, thresholdInput = null) => {
  const [totals, monthlyTrend] = await Promise.all([
    getCurrentTotals(userId),
    getMonthlySpendingTrend(userId),
  ]);

  const avgMonthlyExpense = monthlyTrend.length
    ? monthlyTrend.reduce((acc, month) => acc + Number(month.expenses || 0), 0) / monthlyTrend.length
    : 0;

  const suggestedThreshold = round(avgMonthlyExpense * 1);
  const threshold = thresholdInput !== null && thresholdInput !== undefined
    ? Math.max(0, Number(thresholdInput))
    : suggestedThreshold;

  const buffer = totals.currentBalance - threshold;
  const avgDailyBurn = avgMonthlyExpense / 30;

  const daysUntilThreshold = avgDailyBurn > 0
    ? Math.max(0, Math.floor(buffer / avgDailyBurn))
    : null;

  const monthsOfCoverage = avgMonthlyExpense > 0
    ? totals.currentBalance / avgMonthlyExpense
    : null;

  const savingsRate = Number(totals.savingsRate || 0);
  let safetyScore = 0;

  if (monthsOfCoverage !== null) {
    safetyScore += Math.min(40, monthsOfCoverage * 8);
  }

  if (savingsRate > 0) {
    safetyScore += Math.min(35, savingsRate * 1.2);
  }

  if (totals.currentBalance > threshold) {
    safetyScore += 25;
  }

  safetyScore = Math.max(0, Math.min(100, round(safetyScore)));

  const riskBand = safetyScore >= 75 ? 'low' : safetyScore >= 45 ? 'medium' : 'high';

  const recommendedActions = [];
  if (monthsOfCoverage !== null && monthsOfCoverage < 3) {
    recommendedActions.push('Build a 3-month expense buffer to improve cash runway stability.');
  }
  if (savingsRate < 10) {
    recommendedActions.push('Increase monthly savings rate above 10% by reducing top discretionary categories.');
  }
  if (totals.currentBalance < threshold) {
    recommendedActions.push('Prioritize near-term liquidity: defer non-essential spending until balance exceeds threshold.');
  }
  if (!recommendedActions.length) {
    recommendedActions.push('Maintain current habits and review category budgets weekly to keep safety score high.');
  }

  return {
    currentBalance: totals.currentBalance,
    threshold: round(threshold),
    avgMonthlyExpense: round(avgMonthlyExpense),
    avgDailyBurn: round(avgDailyBurn),
    daysUntilThreshold,
    monthsOfCoverage: monthsOfCoverage === null ? null : round(monthsOfCoverage),
    safetyScore,
    riskBand,
    recommendedActions,
  };
};

export default {
  getCurrentTotals,
  getMonthlyMetricsForAI,
  getCategoryBreakdown,
  getMonthlySpendingTrend,
  getAnomalies,
  getRiskLevel,
  getDashboardMetrics,
  getWeeklySpend,
  getRunwayAndSafety,
};
