import { query } from '../db/postgres.js';
import { getCurrentTotals, getRiskLevel } from './analyticsService.js';

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const toDateKey = (value) => new Date(value).toISOString().split('T')[0];

const addDays = (date, days) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const dateDiffDays = (start, end) => {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.floor((end.getTime() - start.getTime()) / msPerDay);
};

const stdDev = (values) => {
  if (!values.length) return 0;
  const mean = values.reduce((acc, value) => acc + value, 0) / values.length;
  const variance = values.reduce((acc, value) => acc + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
};

const movingAverage = (series, index, windowSize = 14) => {
  const start = Math.max(0, index - windowSize + 1);
  const window = series.slice(start, index + 1);
  return window.reduce((acc, value) => acc + value, 0) / window.length;
};

const confidenceFromVolatility = (horizon, volatility, baseNet) => {
  const normalizedVolatility = Math.abs(baseNet) > 0 ? volatility / Math.abs(baseNet) : volatility;
  if (horizon <= 7 && normalizedVolatility < 2) return 'high';
  if (horizon <= 21 && normalizedVolatility < 4) return 'medium';
  return 'low';
};

const buildDailySeries = (transactions) => {
  const dailyNetByDate = new Map();

  transactions.forEach((transaction) => {
    const key = toDateKey(transaction.date);
    const amount = Number(transaction.amount || 0);
    const signed = transaction.type === 'income' ? amount : -amount;
    dailyNetByDate.set(key, (dailyNetByDate.get(key) || 0) + signed);
  });

  const firstDate = new Date(transactions[0].date);
  const lastDate = new Date(transactions[transactions.length - 1].date);

  const points = [];
  for (let step = 0; step <= dateDiffDays(firstDate, lastDate); step += 1) {
    const day = addDays(firstDate, step);
    const key = toDateKey(day);
    points.push({
      date: key,
      netChange: Number(dailyNetByDate.get(key) || 0),
      dow: day.getUTCDay(),
    });
  }

  return points;
};

const calculateSeasonality = (dailySeries) => {
  const weekdayBuckets = new Map();

  dailySeries.forEach((point, index) => {
    const trend = movingAverage(dailySeries.map((item) => item.netChange), index, 14);
    const residual = point.netChange - trend;
    if (!weekdayBuckets.has(point.dow)) {
      weekdayBuckets.set(point.dow, []);
    }
    weekdayBuckets.get(point.dow).push(residual);
  });

  const seasonalByDow = new Map();
  for (let dow = 0; dow < 7; dow += 1) {
    const values = weekdayBuckets.get(dow) || [];
    const seasonal = values.length
      ? values.reduce((acc, value) => acc + value, 0) / values.length
      : 0;
    seasonalByDow.set(dow, seasonal);
  }

  return seasonalByDow;
};

const calculateDailyBalances = (dailySeries) => {
  let runningBalance = 0;
  return dailySeries.map((point) => {
    runningBalance += point.netChange;
    return {
      date: point.date,
      balance: round(runningBalance),
    };
  });
};

const calculateSpendingTrend = (transactions) => {
  const expensesByDate = new Map();

  transactions
    .filter((item) => item.type === 'expense')
    .forEach((item) => {
      const key = toDateKey(item.date);
      expensesByDate.set(key, (expensesByDate.get(key) || 0) + Number(item.amount || 0));
    });

  const values = Array.from(expensesByDate.values());
  if (values.length < 14) {
    return 'stable';
  }

  const recent = values.slice(-7).reduce((acc, value) => acc + value, 0) / 7;
  const previous = values.slice(-14, -7).reduce((acc, value) => acc + value, 0) / 7;
  const ratio = previous > 0 ? (recent - previous) / previous : 0;

  if (ratio > 0.1) return 'increasing';
  if (ratio < -0.1) return 'decreasing';
  return 'stable';
};

const storeForecast = async (userId, forecasts) => {
  await query('DELETE FROM forecasts WHERE user_id = $1', [userId]);

  for (const forecast of forecasts) {
    await query(
      'INSERT INTO forecasts (user_id, forecast_date, predicted_balance, confidence_level) VALUES ($1, $2, $3, $4)',
      [userId, forecast.date, forecast.predictedBalance, forecast.confidenceLevel]
    );
  }
};

export const generateForecast = async (userId, days = 30) => {
  const result = await query(
    `SELECT date, type, amount
     FROM transactions
     WHERE user_id = $1
     ORDER BY date ASC`,
    [userId]
  );

  const transactions = result.rows;
  if (!transactions.length) {
    return {
      forecasts: [],
      dailyBalances: [],
      message: 'No transaction history available for forecasting.',
    };
  }

  const dailySeries = buildDailySeries(transactions);
  const totalIncome = transactions
    .filter((item) => item.type === 'income')
    .reduce((acc, item) => acc + Number(item.amount || 0), 0);
  const totalExpenses = transactions
    .filter((item) => item.type === 'expense')
    .reduce((acc, item) => acc + Number(item.amount || 0), 0);
  const observedDays = Math.max(dailySeries.length, 1);
  const avgDailyIncome = totalIncome / observedDays;
  const avgDailyExpenses = totalExpenses / observedDays;
  const avgDailyChange = avgDailyIncome - avgDailyExpenses;
  const dailyBalances = calculateDailyBalances(dailySeries);
  const netChanges = dailySeries.map((point) => point.netChange);
  const smoothed = netChanges.map((_, index) => movingAverage(netChanges, index, 14));
  const seasonalByDow = calculateSeasonality(dailySeries);
  const residuals = dailySeries.map((point, index) => point.netChange - smoothed[index] - seasonalByDow.get(point.dow));
  const volatility = stdDev(residuals);

  const recentTrendWindow = smoothed.slice(-14);
  const movingAverageTrend = recentTrendWindow.length
    ? recentTrendWindow.reduce((acc, value) => acc + value, 0) / recentTrendWindow.length
    : 0;

  const lastHistoricalDate = new Date(dailySeries[dailySeries.length - 1].date);
  let projectedBalance = dailyBalances[dailyBalances.length - 1].balance;

  const forecasts = [];
  for (let day = 1; day <= days; day += 1) {
    const forecastDate = addDays(lastHistoricalDate, day);
    const dayOfWeek = forecastDate.getUTCDay();
    const seasonalComponent = Number(seasonalByDow.get(dayOfWeek) || 0);

    const expectedNet = movingAverageTrend + seasonalComponent;
    projectedBalance += expectedNet;

    forecasts.push({
      date: toDateKey(forecastDate),
      predictedBalance: round(projectedBalance),
      expectedNetChange: round(expectedNet),
      confidenceLevel: confidenceFromVolatility(day, volatility, movingAverageTrend),
    });
  }

  await storeForecast(userId, forecasts);

  const runoutProjection = forecasts.find((point) => point.predictedBalance <= 0);

  return {
    currentBalance: dailyBalances[dailyBalances.length - 1].balance,
    avgDailyIncome: round(avgDailyIncome),
    avgDailyExpenses: round(avgDailyExpenses),
    avgDailyChange: round(avgDailyChange),
    dailyBalances,
    forecasts,
    summary: {
      movingAverageTrend: round(movingAverageTrend),
      weeklySeasonality: Array.from(seasonalByDow.entries()).map(([dow, value]) => ({
        dayOfWeek: dow,
        seasonalImpact: round(value),
      })),
      volatility: round(volatility),
      spendingTrend: calculateSpendingTrend(transactions),
      projectedRunoutDate: runoutProjection ? runoutProjection.date : null,
    },
  };
};

export const getForecasts = async (userId) => {
  const result = await query(
    `SELECT forecast_date, predicted_balance, confidence_level
     FROM forecasts
     WHERE user_id = $1
     ORDER BY forecast_date ASC`,
    [userId]
  );

  return result.rows;
};

export const getFinancialMetrics = async (userId) => {
  const totals = await getCurrentTotals(userId);

  return {
    currentBalance: totals.currentBalance,
    totalIncome: totals.totalIncome,
    totalExpenses: totals.totalExpenses,
    riskLevel: getRiskLevel(totals.currentBalance, totals.totalExpenses),
    savingsRate: totals.savingsRate,
  };
};

export default {
  generateForecast,
  getForecasts,
  getFinancialMetrics,
};
