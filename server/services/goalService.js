import { query } from '../db/postgres.js';

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const addMonths = (date, months) => {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
};

const getAverageMonthlyNet = async (userId) => {
  const result = await query(
    `SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
     FROM transactions
     WHERE user_id = $1
       AND date >= CURRENT_DATE - INTERVAL '180 days'
     GROUP BY date_trunc('month', date)
     ORDER BY date_trunc('month', date) DESC
     LIMIT 6`,
    [userId]
  );

  if (!result.rows.length) {
    return 0;
  }

  const monthlyNets = result.rows.map((row) => Number(row.income || 0) - Number(row.expenses || 0));
  return monthlyNets.reduce((acc, value) => acc + value, 0) / monthlyNets.length;
};

const enrichGoal = async (userId, goal) => {
  const targetAmount = Number(goal.target_amount || 0);
  const currentAmount = Number(goal.current_amount || 0);
  const remainingAmount = Math.max(0, targetAmount - currentAmount);

  const today = new Date();
  const targetDate = goal.target_date ? new Date(goal.target_date) : null;
  const monthsLeft = targetDate
    ? Math.max(1, Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24 * 30)))
    : 6;

  const requiredMonthlyContribution = remainingAmount > 0 ? remainingAmount / monthsLeft : 0;
  const avgMonthlyNet = await getAverageMonthlyNet(userId);
  const projectedMonthlyContribution = Math.max(0, avgMonthlyNet * 0.5);

  const projectedMonthsToGoal = projectedMonthlyContribution > 0
    ? Math.ceil(remainingAmount / projectedMonthlyContribution)
    : null;

  const projectedCompletionDate = projectedMonthsToGoal !== null
    ? addMonths(today, projectedMonthsToGoal).toISOString().split('T')[0]
    : null;

  const progressPercentage = targetAmount > 0
    ? Math.min(100, round((currentAmount / targetAmount) * 100))
    : 0;

  const onTrack = projectedMonthlyContribution >= requiredMonthlyContribution;

  return {
    ...goal,
    target_amount: round(targetAmount),
    current_amount: round(currentAmount),
    remaining_amount: round(remainingAmount),
    required_monthly_contribution: round(requiredMonthlyContribution),
    projected_monthly_contribution: round(projectedMonthlyContribution),
    projected_completion_date: projectedCompletionDate,
    progress_percentage: progressPercentage,
    forecast_status: onTrack ? 'on_track' : 'at_risk',
  };
};

export const createGoal = async (userId, payload) => {
  const { name, goal_type: goalType, target_amount: targetAmount, target_date: targetDate } = payload;

  const result = await query(
    `INSERT INTO goals (user_id, name, goal_type, target_amount, current_amount, target_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [userId, name, goalType, targetAmount, 0, targetDate || null, 'active']
  );

  return result.rows[0];
};

export const updateGoalProgress = async (userId, goalId, currentAmount) => {
  const result = await query(
    `UPDATE goals
     SET current_amount = $1,
         status = CASE WHEN $1 >= target_amount THEN 'completed' ELSE status END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [currentAmount, goalId, userId]
  );

  return result.rows[0] || null;
};

export const deleteGoal = async (userId, goalId) => {
  const result = await query(
    `DELETE FROM goals WHERE id = $1 AND user_id = $2 RETURNING id`,
    [goalId, userId]
  );

  return result.rows.length > 0;
};

export const getGoals = async (userId) => {
  const result = await query(
    `SELECT *
     FROM goals
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  const enriched = [];
  for (const goal of result.rows) {
    enriched.push(await enrichGoal(userId, goal));
  }

  return enriched;
};

export default {
  createGoal,
  updateGoalProgress,
  deleteGoal,
  getGoals,
};
