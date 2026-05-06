import { query } from '../../db/postgres.js';
import { resolveContext } from './contextResolver.js';
import { buildSqlPlan } from './sqlPlanner.js';
import { executeSqlPlan } from './sqlBuilder.js';
import { generateResponse } from './responseGenerator.js';
import { generateForecast } from '../forecastService.js';

const lastIntentStore = new Map();

const FORECAST_INTENT_TERMS = [
  'forecast', 'future', 'prediction', 'predict', 'project', 'projection',
  'run out', 'runout', 'when will i run out', 'balance runout',
];

const SQL_INTENT_TERMS = [
  'how much', 'total', 'spent', 'spend', 'income', 'expense',
  'how many', 'count', 'average', 'avg', 'list', 'show', 'find', 'search',
  'why', 'increase', 'decrease', 'most', 'top', 'highest',
];

const classifyIntent = (question, knownCategories = [], hasLastIntent = false) => {
  const q = String(question || '').toLowerCase().trim();
  if (!q) {
    return 'chat';
  }

  if (FORECAST_INTENT_TERMS.some((term) => q.includes(term))) {
    return 'forecast';
  }

  const words = q.split(/\s+/).filter(Boolean);
  const hasSqlKeyword = SQL_INTENT_TERMS.some((term) => q.includes(term));
  const hasCategoryKeyword = knownCategories.some((category) => q.includes(String(category || '').toLowerCase()));
  const isSingleWordFollowUp = words.length === 1 && hasLastIntent;

  if (hasSqlKeyword || hasCategoryKeyword || isSingleWordFollowUp) {
    return 'sql';
  }

  return 'chat';
};

const getKnownCategoriesForUser = async (userId) => {
  const result = await query(
    `SELECT category
     FROM transactions
     WHERE user_id = $1
     GROUP BY category
     ORDER BY COUNT(*) DESC, category ASC
     LIMIT 200`,
    [userId]
  );

  return result.rows.map((row) => String(row.category || '').trim()).filter(Boolean);
};

export const getLastIntent = (userId) => lastIntentStore.get(Number(userId)) || null;

export const setLastIntent = (userId, intent) => {
  const normalized = {
    dateRangeKey: intent?.dateRangeKey || 'last_30_days',
    transactionType: intent?.transactionType || 'expense',
    categories: Array.isArray(intent?.categories) ? intent.categories : [],
  };
  lastIntentStore.set(Number(userId), normalized);
  return normalized;
};

export const askFinanceQuestion = async (userId, userQuestion) => {
  const knownCategories = await getKnownCategoriesForUser(userId);
  const lastIntent = getLastIntent(userId);
  const intent = classifyIntent(userQuestion, knownCategories, Boolean(lastIntent));

  if (intent === 'forecast') {
    const forecast = await generateForecast(userId, 60);
    if (!forecast.forecasts?.length) {
      return {
        answer: forecast.message || 'No transactions found',
        plan: null,
        sqlResult: null,
        lastIntent,
        context: {
          question: String(userQuestion || '').trim(),
          wasExpanded: false,
          intent: 'forecast',
        },
      };
    }

    const projectedRunoutDate = forecast.summary?.projectedRunoutDate;
    const runoutText = projectedRunoutDate
      ? ` Your balance may run out around ${projectedRunoutDate}.`
      : ' Your balance does not run out in the current forecast horizon.';

    return {
      answer: `Forecast for the next 60 days: current balance ${Number(forecast.currentBalance || 0).toFixed(2)}, average daily income ${Number(forecast.avgDailyIncome || 0).toFixed(2)}, average daily expenses ${Number(forecast.avgDailyExpenses || 0).toFixed(2)}, and net daily change ${Number(forecast.avgDailyChange || 0).toFixed(2)}.${runoutText}`,
      plan: null,
      sqlResult: null,
      lastIntent,
      context: {
        question: String(userQuestion || '').trim(),
        wasExpanded: false,
        intent: 'forecast',
      },
    };
  }

  if (intent === 'chat') {
    return {
      answer: 'I can help with spending, category breakdowns, and forecasts. Try: "How much did I spend on Groceries?" or "What\'s my forecast?"',
      plan: null,
      sqlResult: null,
      lastIntent,
      context: {
        question: String(userQuestion || '').trim(),
        wasExpanded: false,
        intent: 'chat',
      },
    };
  }

  const context = resolveContext({
    question: userQuestion,
    lastIntent,
    knownCategories,
  });

  const mergedIntent = {
    dateRangeKey: context.carryIntent?.dateRangeKey || lastIntent?.dateRangeKey,
    transactionType: context.carryIntent?.transactionType || lastIntent?.transactionType,
    categories: context.carryIntent?.categories?.length
      ? context.carryIntent.categories
      : (lastIntent?.categories || []),
  };

  const plan = await buildSqlPlan({
    question: context.question,
    knownCategories,
    lastIntent: mergedIntent,
  });

  const sqlResult = await executeSqlPlan({
    queryFn: query,
    userId,
    plan,
  });

  const answer = generateResponse({ plan, sqlResult });

  const updatedIntent = setLastIntent(userId, {
    dateRangeKey: plan.dateRangeKey,
    transactionType: plan.transactionType,
    categories: plan.filters?.categories || [],
  });

  return {
    answer,
    plan,
    sqlResult,
    lastIntent: updatedIntent,
    context,
  };
};

export default {
  askFinanceQuestion,
  getLastIntent,
  setLastIntent,
};
