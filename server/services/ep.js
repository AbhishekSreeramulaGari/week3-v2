import OpenAI from 'openai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from '../db/postgres.js';
import { getMonthlyMetricsForAI, getCurrentTotals, getWeeklySpend } from './analyticsService.js';
import { generateForecast } from './forecastService.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const openaiClient = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

const CATEGORY_ALIASES = {
  food: ['Dining', 'Groceries'],
  dining: ['Dining'],
  grocery: ['Groceries'],
  groceries: ['Groceries'],
  transport: ['Transportation'],
  transportation: ['Transportation'],
  health: ['Healthcare'],
  healthcare: ['Healthcare'],
  travel: ['Travel'],
  shopping: ['Shopping'],
  utility: ['Utilities'],
  utilities: ['Utilities'],
  entertainment: ['Entertainment'],
  rent: ['Rent'],
};

const CATEGORY_TERM_ALIASES = {
  food: ['food', 'dining', 'grocery', 'groceries', 'restaurant', 'restaurants', 'cafe', 'coffee', 'meal', 'takeout'],
  dining: ['dining', 'restaurant', 'restaurants', 'cafe', 'coffee', 'meal', 'takeout'],
  grocery: ['grocery', 'groceries', 'supermarket'],
  groceries: ['grocery', 'groceries', 'supermarket'],
  transport: ['transport', 'transportation', 'uber', 'taxi', 'bus', 'train', 'fuel', 'gas'],
  transportation: ['transport', 'transportation', 'uber', 'taxi', 'bus', 'train', 'fuel', 'gas'],
  health: ['health', 'healthcare', 'medical', 'doctor', 'pharmacy'],
  healthcare: ['health', 'healthcare', 'medical', 'doctor', 'pharmacy'],
  travel: ['travel', 'flight', 'hotel', 'trip'],
  shopping: ['shopping', 'retail', 'store'],
  utility: ['utility', 'utilities', 'electric', 'water', 'internet', 'phone'],
  utilities: ['utility', 'utilities', 'electric', 'water', 'internet', 'phone'],
  entertainment: ['entertainment', 'movie', 'games', 'streaming'],
  rent: ['rent', 'lease', 'housing'],
};

const QUESTION_NORMALIZATION_MAP = {
  groceris: 'groceries',
  grocerry: 'grocery',
  grocerries: 'groceries',
  dinning: 'dining',
  resturant: 'restaurant',
  restaurent: 'restaurant',
  tranport: 'transport',
  trasnport: 'transport',
  utilites: 'utilities',
  helth: 'health',
  entertinment: 'entertainment',
  foods: 'food',
};

const normalizeQuestionText = (question) => {
  const raw = String(question || '');
  if (!raw.trim()) {
    return raw;
  }

  return raw
    .split(/(\W+)/)
    .map((token) => {
      const lower = token.toLowerCase();
      if (QUESTION_NORMALIZATION_MAP[lower]) {
        return QUESTION_NORMALIZATION_MAP[lower];
      }
      return token;
    })
    .join('');
};

const resolveDateRange = (question) => {
  const q = (question || '').toLowerCase();

  if (q.includes('last quarter')) {
    return {
      startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'",
      endExpr: "date_trunc('quarter', CURRENT_DATE)",
      label: 'last quarter',
    };
  }

  if (q.includes('this quarter')) {
    return {
      startExpr: "date_trunc('quarter', CURRENT_DATE)",
      endExpr: "date_trunc('quarter', CURRENT_DATE) + INTERVAL '3 months'",
      label: 'this quarter',
    };
  }

  if (q.includes('last month')) {
    return {
      startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'",
      endExpr: "date_trunc('month', CURRENT_DATE)",
      label: 'last month',
    };
  }

  if (q.includes('this month')) {
    return {
      startExpr: "date_trunc('month', CURRENT_DATE)",
      endExpr: "date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'",
      label: 'this month',
    };
  }

  if (q.includes('last year')) {
    return {
      startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'",
      endExpr: "date_trunc('year', CURRENT_DATE)",
      label: 'last year',
    };
  }

  if (q.includes('this year')) {
    return {
      startExpr: "date_trunc('year', CURRENT_DATE)",
      endExpr: "date_trunc('year', CURRENT_DATE) + INTERVAL '1 year'",
      label: 'this year',
    };
  }

  return {
    startExpr: "CURRENT_DATE - INTERVAL '90 days'",
    endExpr: 'CURRENT_DATE + INTERVAL \'1 day\'',
    label: 'last 90 days',
  };
};

const resolveCategoriesFromQuestion = (question) => {
  const q = (question || '').toLowerCase();
  const categories = new Set();

  for (const [keyword, mapped] of Object.entries(CATEGORY_ALIASES)) {
    if (q.includes(keyword)) {
      mapped.forEach((value) => categories.add(value));
    }
  }

  return Array.from(categories);
};

const resolveSearchTermsFromQuestion = (question) => {
  const q = (question || '').toLowerCase();
  const terms = new Set();

  for (const [keyword, mapped] of Object.entries(CATEGORY_TERM_ALIASES)) {
    if (q.includes(keyword)) {
      mapped.forEach((value) => terms.add(value.toLowerCase()));
    }
  }

  return Array.from(terms);
};

const DATE_RANGE_BY_KEY = {
  last_7_days: {
    startExpr: "CURRENT_DATE - INTERVAL '7 days'",
    endExpr: "CURRENT_DATE + INTERVAL '1 day'",
    label: 'last 7 days',
  },
  last_30_days: {
    startExpr: "CURRENT_DATE - INTERVAL '30 days'",
    endExpr: "CURRENT_DATE + INTERVAL '1 day'",
    label: 'last 30 days',
  },
  last_90_days: {
    startExpr: "CURRENT_DATE - INTERVAL '90 days'",
    endExpr: "CURRENT_DATE + INTERVAL '1 day'",
    label: 'last 90 days',
  },
  this_month: {
    startExpr: "date_trunc('month', CURRENT_DATE)",
    endExpr: "date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'",
    label: 'this month',
  },
  last_month: {
    startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'",
    endExpr: "date_trunc('month', CURRENT_DATE)",
    label: 'last month',
  },
  this_quarter: {
    startExpr: "date_trunc('quarter', CURRENT_DATE)",
    endExpr: "date_trunc('quarter', CURRENT_DATE) + INTERVAL '3 months'",
    label: 'this quarter',
  },
  last_quarter: {
    startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'",
    endExpr: "date_trunc('quarter', CURRENT_DATE)",
    label: 'last quarter',
  },
  this_year: {
    startExpr: "date_trunc('year', CURRENT_DATE)",
    endExpr: "date_trunc('year', CURRENT_DATE) + INTERVAL '1 year'",
    label: 'this year',
  },
  last_year: {
    startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'",
    endExpr: "date_trunc('year', CURRENT_DATE)",
    label: 'last year',
  },
  all_time: {
    startExpr: "DATE '1970-01-01'",
    endExpr: "CURRENT_DATE + INTERVAL '1 day'",
    label: 'all time',
  },
};

const PREVIOUS_DATE_RANGE_BY_KEY = {
  last_7_days: {
    startExpr: "CURRENT_DATE - INTERVAL '14 days'",
    endExpr: "CURRENT_DATE - INTERVAL '7 days'",
    label: 'previous 7 days',
  },
  last_30_days: {
    startExpr: "CURRENT_DATE - INTERVAL '60 days'",
    endExpr: "CURRENT_DATE - INTERVAL '30 days'",
    label: 'previous 30 days',
  },
  last_90_days: {
    startExpr: "CURRENT_DATE - INTERVAL '180 days'",
    endExpr: "CURRENT_DATE - INTERVAL '90 days'",
    label: 'previous 90 days',
  },
  this_month: {
    startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'",
    endExpr: "date_trunc('month', CURRENT_DATE)",
    label: 'last month',
  },
  last_month: {
    startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '2 months'",
    endExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'",
    label: 'month before last',
  },
  this_quarter: {
    startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'",
    endExpr: "date_trunc('quarter', CURRENT_DATE)",
    label: 'last quarter',
  },
  last_quarter: {
    startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '6 months'",
    endExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'",
    label: 'quarter before last',
  },
  this_year: {
    startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'",
    endExpr: "date_trunc('year', CURRENT_DATE)",
    label: 'last year',
  },
  last_year: {
    startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '2 years'",
    endExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'",
    label: 'year before last',
  },
};

const stripJsonFence = (text) => String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();

const getKnownCategoriesForUser = async (userId) => {
  const result = await query(
    `SELECT category
     FROM transactions
     WHERE user_id = $1
     GROUP BY category
     ORDER BY COUNT(*) DESC, category ASC
     LIMIT 100`,
    [userId]
  );

  return result.rows
    .map((row) => String(row.category || '').trim())
    .filter(Boolean);
};

const normalizeCategoriesToKnown = (categories, knownCategories) => {
  if (!knownCategories.length) {
    return categories;
  }

  const knownByLower = new Map(knownCategories.map((value) => [value.toLowerCase(), value]));
  const normalized = [];

  for (const category of categories) {
    const matched = knownByLower.get(String(category || '').toLowerCase());
    if (matched) {
      normalized.push(matched);
    }
  }

  return Array.from(new Set(normalized));
};

const sanitizePlan = (rawPlan, question, knownCategories = []) => {
  const q = String(question || '').toLowerCase();
  const metric = ['total', 'average', 'count', 'list', 'breakdown', 'trend', 'comparison'].includes(rawPlan?.metric)
    ? rawPlan.metric
    : 'total';

  const rawFilters = rawPlan?.filters && typeof rawPlan.filters === 'object' ? rawPlan.filters : {};

  let transactionType = rawPlan?.transactionType;
  if (!['income', 'expense', 'all'].includes(transactionType)) {
    transactionType = q.includes('income') && !q.includes('expense') && !q.includes('spend') ? 'income' : 'expense';
  }

  const dateRangeKey = DATE_RANGE_BY_KEY[rawPlan?.dateRangeKey] ? rawPlan.dateRangeKey : 'last_30_days';
  const weekendsOnly = Boolean(rawFilters.weekendsOnly ?? rawPlan?.weekendsOnly);

  let limit = Math.min(Math.max(Number(rawPlan?.limit) || 10, 1), 50);
  if (metric === 'breakdown' || q.includes('most') || q.includes('top') || q.includes('highest')) {
    limit = Math.min(limit, 5);
  }

  const groupBy = ['category', 'merchant', 'date'].includes(rawPlan?.groupBy)
    ? rawPlan.groupBy
    : null;

  const plannedCategories = Array.isArray(rawFilters.categories)
    ? rawFilters.categories.map((value) => String(value || '').trim()).filter(Boolean).slice(0, 12)
    : Array.isArray(rawPlan?.categories)
      ? rawPlan.categories.map((value) => String(value || '').trim()).filter(Boolean).slice(0, 12)
    : resolveCategoriesFromQuestion(q);

  let categories = normalizeCategoriesToKnown(plannedCategories, knownCategories);
  if (!categories.length) {
    categories = normalizeCategoriesToKnown(resolveCategoriesFromQuestion(q), knownCategories);
  }

  const categoryTermsFromPlan = Array.isArray(rawFilters.categoryTerms)
    ? rawFilters.categoryTerms.map((value) => String(value || '').trim().toLowerCase()).filter(Boolean).slice(0, 12)
    : Array.isArray(rawPlan?.categoryTerms)
      ? rawPlan.categoryTerms.map((value) => String(value || '').trim().toLowerCase()).filter(Boolean).slice(0, 12)
    : [];

  const categoryTerms = Array.from(new Set([
    ...categoryTermsFromPlan,
    ...resolveSearchTermsFromQuestion(q),
  ]));

  return {
    metric,
    transactionType,
    dateRangeKey,
    groupBy,
    weekendsOnly,
    categories,
    categoryTerms,
    limit,
  };
};

const buildSqlPlannerPrompt = (question, knownCategories = []) => `
You are a strict financial query planner that converts user questions into a SQL query plan.

Schema:
transactions(user_id, date, category, type, amount, description, merchant)

Known categories (use ONLY these exact values):
${knownCategories.length ? knownCategories.join(', ') : 'none'}

Return ONLY valid minified JSON:
{
  "metric": "total|average|count|list|breakdown|trend|comparison",
  "transactionType": "expense|income|all",
  "dateRangeKey": "last_7_days|last_30_days|last_90_days|this_month|last_month|this_quarter|last_quarter|this_year|last_year|all_time",
  "groupBy": "category|merchant|date|null",
  "filters": {
    "categories": [],
    "categoryTerms": [],
    "weekendsOnly": false
  },
  "limit": 10
}

Strict Rules:
- NEVER output anything except JSON.
- Choose "expense" unless question explicitly refers to income.
- Default dateRangeKey = "last_30_days" (NOT 90 — too noisy).
- Use:
  - "total" → for "how much"
  - "breakdown" → for "where did I spend most"
  - "trend" → for "why did expenses increase" (requires time grouping)
  - "comparison" → for "increase/decrease vs previous period"
  - "list" → for transactions
- "why" questions MUST map to "comparison" or "trend" (never "total").
- If user asks "where most", you MUST:
  - set metric = "breakdown"
  - groupBy = "category"
  - sort implied by highest amount
- If question implies ranking, keep limit ≤ 5.
- NEVER invent categories. If unsure, leave categories empty and rely on categoryTerms.
- categoryTerms should capture semantic hints (e.g. "food", "rent", "travel").
- Use groupBy:
  - "category" → spending distribution
  - "merchant" → specific vendors
  - "date" → trends over time

Examples:

Q: "Why did expenses increase?"
→ {
  "metric":"comparison",
  "transactionType":"expense",
  "dateRangeKey":"this_month",
  "groupBy":"category",
  "filters":{"categories":[],"categoryTerms":[],"weekendsOnly":false},
  "limit":5
}

Q: "Where did I spend most?"
→ {
  "metric":"breakdown",
  "transactionType":"expense",
  "dateRangeKey":"last_30_days",
  "groupBy":"category",
  "filters":{"categories":[],"categoryTerms":[],"weekendsOnly":false},
  "limit":5
}

Q: "Show my recent food expenses"
→ {
  "metric":"list",
  "transactionType":"expense",
  "dateRangeKey":"last_30_days",
  "groupBy":null,
  "filters":{"categories":[],"categoryTerms":["food","restaurant"],"weekendsOnly":false},
  "limit":10
}

Question: ${question}
`;

const buildWhereForPlan = (dateRange, plan, userId) => {
  const params = [userId];
  const where = [
    'user_id = $1',
    `date >= ${dateRange.startExpr}`,
    `date < ${dateRange.endExpr}`,
  ];

  if (plan.transactionType !== 'all') {
    where.push(`type = '${plan.transactionType}'`);
  }

  if (plan.categories.length) {
    params.push(plan.categories.map((category) => category.toLowerCase()));
    where.push(`LOWER(TRIM(COALESCE(category, ''))) = ANY($${params.length}::text[])`);
  }

  if (plan.categoryTerms.length) {
    params.push(plan.categoryTerms.map((term) => `%${term}%`));
    const patternsIndex = params.length;
    where.push(`(
      LOWER(COALESCE(category, '')) LIKE ANY($${patternsIndex}::text[])
      OR LOWER(COALESCE(description, '')) LIKE ANY($${patternsIndex}::text[])
      OR LOWER(COALESCE(merchant, '')) LIKE ANY($${patternsIndex}::text[])
    )`);
  }

  if (plan.weekendsOnly) {
    where.push('EXTRACT(DOW FROM date) IN (0, 6)');
  }

  return { where, params };
};

const isFoodScopedPlan = (plan) => {
  const categorySet = new Set((plan.categories || []).map((value) => String(value || '').toLowerCase()));
  const termSet = new Set((plan.categoryTerms || []).map((value) => String(value || '').toLowerCase()));

  const foodCategories = ['dining', 'groceries'];
  const foodTerms = ['food', 'dining', 'grocery', 'groceries', 'restaurant', 'meal', 'takeout', 'cafe', 'coffee'];

  return foodCategories.some((value) => categorySet.has(value))
    || foodTerms.some((value) => termSet.has(value));
};

const hasNoMatches = (responseText) => /no matching transactions/i.test(String(responseText || ''));

const tryExecutePlanWithFallbacks = async (userId, question, plan) => {
  const attempts = [plan];

  if (plan.categories.length) {
    attempts.push({ ...plan, categories: [] });
  }

  if (plan.dateRangeKey === 'last_30_days') {
    attempts.push({ ...plan, dateRangeKey: 'last_90_days' });
  }

  if (plan.dateRangeKey !== 'all_time') {
    attempts.push({ ...plan, dateRangeKey: 'all_time' });
  }

  let lastResult;
  for (const candidate of attempts) {
    lastResult = await executeSqlPlan(userId, question, candidate);
    if (!hasNoMatches(lastResult?.response)) {
      return lastResult;
    }
  }

  return lastResult;
};

const executeSqlPlan = async (userId, question, plan) => {
  const dateRange = DATE_RANGE_BY_KEY[plan.dateRangeKey] || DATE_RANGE_BY_KEY.last_30_days;
  const { where, params } = buildWhereForPlan(dateRange, plan, userId);

  if (plan.metric === 'list') {
    params.push(plan.limit);
    const rowsResult = await query(
      `SELECT id, date, category, type, amount, description, merchant
       FROM transactions
       WHERE ${where.join(' AND ')}
       ORDER BY date DESC
       LIMIT $${params.length}`,
      params
    );

    if (!rowsResult.rows.length) {
      return {
        response: `I generated and ran a SQL query for "${question}" in ${dateRange.label}, and found no matching transactions.`,
        semanticMatches: [],
      };
    }

    const preview = rowsResult.rows
      .slice(0, 5)
      .map((row) => `${new Date(row.date).toISOString().split('T')[0]} | ${row.category} | ${formatCurrency(row.amount)} | ${row.description || row.merchant || 'n/a'}`)
      .join('\n');

    return {
      response: `I generated and ran a SQL query for "${question}" in ${dateRange.label}. Found ${rowsResult.rows.length} transactions.\n${preview}`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'breakdown') {
    const groupField = plan.groupBy === 'merchant' ? 'merchant' : 'category';
    params.push(plan.limit);
    const breakdownResult = await query(
      `SELECT
        COALESCE(NULLIF(TRIM(${groupField}), ''), 'Unspecified') AS bucket,
        COALESCE(SUM(amount), 0) AS total_amount,
        COUNT(*) AS transaction_count
       FROM transactions
       WHERE ${where.join(' AND ')}
       GROUP BY bucket
       ORDER BY total_amount DESC
       LIMIT $${params.length}`,
      params
    );

    if (!breakdownResult.rows.length) {
      return {
        response: `I ran a SQL breakdown for "${question}" in ${dateRange.label}, but found no matching transactions.`,
        semanticMatches: [],
      };
    }

    const top = breakdownResult.rows[0];
    const summary = breakdownResult.rows
      .slice(0, 3)
      .map((row) => `${row.bucket}: ${formatCurrency(row.total_amount)} (${row.transaction_count} txns)`)
      .join('; ');

    return {
      response: `SQL breakdown: You spent the most on ${top.bucket} in ${dateRange.label}: ${formatCurrency(top.total_amount)} across ${top.transaction_count} transactions. Top categories: ${summary}.`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'trend') {
    const trendResult = await query(
      `SELECT
        date::date AS period,
        COALESCE(SUM(amount), 0) AS total_amount
       FROM transactions
       WHERE ${where.join(' AND ')}
       GROUP BY period
       ORDER BY period ASC`,
      params
    );

    if (!trendResult.rows.length) {
      return {
        response: `I ran a SQL trend analysis for "${question}" in ${dateRange.label}, but found no matching transactions.`,
        semanticMatches: [],
      };
    }

    const totals = trendResult.rows.map((row) => Number(row.total_amount || 0));
    const midpoint = Math.max(1, Math.floor(totals.length / 2));
    const firstHalf = totals.slice(0, midpoint).reduce((sum, value) => sum + value, 0);
    const secondHalf = totals.slice(midpoint).reduce((sum, value) => sum + value, 0);
    const delta = secondHalf - firstHalf;
    const direction = delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'stayed flat';
    const pct = firstHalf > 0 ? (delta / firstHalf) * 100 : null;

    const recent = trendResult.rows
      .slice(-3)
      .map((row) => `${row.period}: ${formatCurrency(row.total_amount)}`)
      .join('; ');

    return {
      response: `SQL trend: Spending ${direction} over ${dateRange.label}${pct === null ? '' : ` by ${Math.abs(pct).toFixed(1)}%`} (first half ${formatCurrency(firstHalf)} vs second half ${formatCurrency(secondHalf)}). Recent days: ${recent}.`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'comparison') {
    const previousDateRange = PREVIOUS_DATE_RANGE_BY_KEY[plan.dateRangeKey] || PREVIOUS_DATE_RANGE_BY_KEY.last_30_days;
    const currentAggregate = await query(
      `SELECT COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS transaction_count
       FROM transactions
       WHERE ${where.join(' AND ')}`,
      params
    );

    const previousWhereBundle = buildWhereForPlan(previousDateRange, plan, userId);
    const previousAggregate = await query(
      `SELECT COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS transaction_count
       FROM transactions
       WHERE ${previousWhereBundle.where.join(' AND ')}`,
      previousWhereBundle.params
    );

    const currentTotal = Number(currentAggregate.rows[0]?.total_amount || 0);
    const previousTotal = Number(previousAggregate.rows[0]?.total_amount || 0);
    const currentCount = Number(currentAggregate.rows[0]?.transaction_count || 0);
    const delta = currentTotal - previousTotal;
    const direction = delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'stayed flat';
    const pct = previousTotal > 0 ? (delta / previousTotal) * 100 : null;

    if (!currentCount && previousTotal === 0) {
      return {
        response: `I ran a SQL comparison for "${question}" across ${dateRange.label} and ${previousDateRange.label}, and there were no matching transactions.`,
        semanticMatches: [],
      };
    }

    const explanationParams = [...params, 3];
    const topDrivers = await query(
      `SELECT
        COALESCE(NULLIF(TRIM(category), ''), 'Unspecified') AS category,
        COALESCE(SUM(amount), 0) AS total_amount
       FROM transactions
       WHERE ${where.join(' AND ')}
       GROUP BY category
       ORDER BY total_amount DESC
       LIMIT $${explanationParams.length}`,
      explanationParams
    );

    const driverSummary = topDrivers.rows.length
      ? topDrivers.rows.map((row) => `${row.category} ${formatCurrency(row.total_amount)}`).join(', ')
      : 'no dominant categories';

    return {
      response: `SQL comparison: Expenses ${direction} from ${formatCurrency(previousTotal)} (${previousDateRange.label}) to ${formatCurrency(currentTotal)} (${dateRange.label})${pct === null ? '' : `, a ${Math.abs(pct).toFixed(1)}% change`}. Top categories in ${dateRange.label}: ${driverSummary}.`,
      semanticMatches: [],
    };
  }

  const aggregateResult = await query(
    `SELECT
      COALESCE(SUM(amount), 0) AS total_amount,
      COALESCE(AVG(amount), 0) AS average_amount,
      COUNT(*) AS transaction_count
     FROM transactions
     WHERE ${where.join(' AND ')}`,
    params
  );

  const row = aggregateResult.rows[0] || {};
  const totalAmount = Number(row.total_amount || 0);
  const averageAmount = Number(row.average_amount || 0);
  const transactionCount = Number(row.transaction_count || 0);

  if (!transactionCount) {
    return {
      response: `I generated and ran a SQL query for "${question}" in ${dateRange.label}, and there were no matching transactions.`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'count') {
    return {
      response: `You have ${transactionCount} matching ${plan.transactionType === 'all' ? '' : `${plan.transactionType} `}transactions in ${dateRange.label}.`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'average') {
    return {
      response: `The average ${plan.transactionType === 'all' ? '' : `${plan.transactionType} `}transaction in ${dateRange.label} is ${formatCurrency(averageAmount)} across ${transactionCount} transactions.`,
      semanticMatches: [],
    };
  }

  let scopeSummary = '';
  if (plan.categories.length || plan.categoryTerms.length) {
    const scopedParams = [...params, Math.min(plan.limit, 3)];
    const scopedBreakdown = await query(
      `SELECT
        COALESCE(NULLIF(TRIM(category), ''), 'Unspecified') AS category,
        COALESCE(SUM(amount), 0) AS total_amount
       FROM transactions
       WHERE ${where.join(' AND ')}
       GROUP BY category
       ORDER BY total_amount DESC
       LIMIT $${scopedParams.length}`,
      scopedParams
    );

    if (scopedBreakdown.rows.length) {
      scopeSummary = ` Top categories: ${scopedBreakdown.rows.map((row) => `${row.category} ${formatCurrency(row.total_amount)}`).join(', ')}.`;
    }
  }

  if (isFoodScopedPlan(plan)) {
    return {
      response: `You spent ${formatCurrency(totalAmount)} on food in ${dateRange.label} across ${transactionCount} transactions.${scopeSummary}`,
      semanticMatches: [],
    };
  }

  return {
    response: `Your total ${plan.transactionType === 'all' ? '' : `${plan.transactionType} `}amount in ${dateRange.label} is ${formatCurrency(totalAmount)} across ${transactionCount} transactions.${scopeSummary}`,
    semanticMatches: [],
  };
};

const maybeHandleSqlBackedQuestion = async (userId, question) => {
  const normalizedQuestion = normalizeQuestionText(question);
  const q = (normalizedQuestion || '').toLowerCase();
  const sqlIntent = [
    'how much', 'total', 'spent', 'spend', 'income', 'expense',
    'how many', 'count', 'average', 'avg', 'list', 'show', 'find', 'search',
    'why', 'increase', 'decrease', 'most', 'top', 'highest',
  ].some((token) => q.includes(token));

  if (!sqlIntent) {
    return null;
  }

  const knownCategories = await getKnownCategoriesForUser(userId);
  const plannerPrompt = buildSqlPlannerPrompt(normalizedQuestion, knownCategories);
  const fallbackMetric = q.includes('why') || q.includes('increase') || q.includes('decrease')
    ? 'comparison'
    : q.includes('most') || q.includes('top') || q.includes('highest')
      ? 'breakdown'
      : q.includes('how many') || q.includes('count')
        ? 'count'
        : q.includes('average') || q.includes('avg')
          ? 'average'
          : q.includes('list') || q.includes('show') || q.includes('find') || q.includes('search')
            ? 'list'
            : 'total';

  const plannerFallback = JSON.stringify({
    metric: fallbackMetric,
    transactionType: q.includes('income') && !q.includes('expense') && !q.includes('spend') ? 'income' : 'expense',
    dateRangeKey: 'last_30_days',
    groupBy: fallbackMetric === 'breakdown' || fallbackMetric === 'comparison' ? 'category' : null,
    filters: {
      weekendsOnly: q.includes('weekend') || q.includes('weekends'),
      categories: normalizeCategoriesToKnown(resolveCategoriesFromQuestion(q), knownCategories),
      categoryTerms: resolveSearchTermsFromQuestion(q),
    },
    limit: 10,
  });

  const rawPlanText = await callLLM(plannerPrompt, {
    maxTokens: 220,
    temperature: 0,
    systemPrompt: 'You produce strict JSON only for SQL query planning.',
    fallbackText: plannerFallback,
  });

  let parsedPlan;
  try {
    parsedPlan = JSON.parse(stripJsonFence(rawPlanText));
  } catch {
    parsedPlan = JSON.parse(plannerFallback);
  }

  const plan = sanitizePlan(parsedPlan, normalizedQuestion, knownCategories);
  return tryExecutePlanWithFallbacks(userId, normalizedQuestion, plan);
};

const getTopMonthlyCategory = async (userId) => {
  const result = await query(
    `SELECT category, COALESCE(SUM(amount), 0) AS total
     FROM transactions
     WHERE user_id = $1
       AND type = 'expense'
       AND date >= date_trunc('month', CURRENT_DATE)
     GROUP BY category
     ORDER BY total DESC
     LIMIT 1`,
    [userId]
  );

  return result.rows[0] || null;
};

const buildInsightsPrompt = (metrics) => {
  const categories = metrics.topCategories.length
    ? metrics.topCategories.map((item) => `${item.category}: ${formatCurrency(item.total)}`).join(', ')
    : 'No category data available';

  return `You are an expert financial analyst.
Given these structured user metrics, return exactly 5 concise bullet points.

Metrics:
- Month: ${metrics.month}
- Monthly income: ${formatCurrency(metrics.monthlyIncome)}
- Monthly expenses: ${formatCurrency(metrics.monthlyExpenses)}
- Savings rate: ${metrics.savingsRate}%
- Spending growth vs last month: ${metrics.spendingGrowthVsLastMonth}%
- Top spending categories: ${categories}

Required output mix:
1) spending behavior insights
2) risk warnings
3) savings recommendations

Rules:
- Use numbers from the input
- Keep each point actionable and concise
- Return bullets only`;
};

const buildChatPrompt = ({
  question,
  totals,
  monthlyMetrics,
  weeklySpend,
  runoutDate,
  topCategory,
}) => {
  const topCategoriesText = monthlyMetrics.topCategories.length
    ? monthlyMetrics.topCategories.map((item) => `${item.category} ${formatCurrency(item.total)}`).join(', ')
    : 'none';

  return `You are a concise personal finance assistant. Answer the user question using these computed metrics.

Computed data:
- Current balance: ${formatCurrency(totals.currentBalance)}
- Total income: ${formatCurrency(totals.totalIncome)}
- Total expenses: ${formatCurrency(totals.totalExpenses)}
- Weekly spending estimate: ${formatCurrency(weeklySpend)}
- This month income: ${formatCurrency(monthlyMetrics.monthlyIncome)}
- This month expenses: ${formatCurrency(monthlyMetrics.monthlyExpenses)}
- Spending growth vs last month: ${monthlyMetrics.spendingGrowthVsLastMonth}%
- Top monthly categories: ${topCategoriesText}
- Top spending category this month: ${topCategory ? `${topCategory.category} (${formatCurrency(topCategory.total)})` : 'none'}
- Balance runout projection date: ${runoutDate || 'not projected in forecast horizon'}

Question: ${question}

Response rules:
- Answer directly in 2-5 sentences
- Include at least one concrete number
- If data is limited, state what is missing briefly`;
};

const callLLM = async (
  prompt,
  {
    maxTokens = 500,
    temperature = 0.5,
    systemPrompt = 'You are a reliable financial assistant.',
    fallbackText = 'Unable to generate AI response right now.',
  } = {}
) => {
  try {
    if (openaiClient) {
      const completion = await openaiClient.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
        max_tokens: maxTokens,
        temperature,
      });
      return completion.choices[0]?.message?.content?.trim() || fallbackText;
    }

    return fallbackText;
  } catch (error) {
    logger.error('LLM call failed', { error: error.message, model: OPENAI_MODEL });
    return fallbackText;
  }
};

const storeInsights = async (userId, insights) => {
  await query('DELETE FROM insights WHERE user_id = $1 AND insight_type = $2', [userId, 'structured_ai']);

  for (const insight of insights) {
    await query(
      'INSERT INTO insights (user_id, insight_text, insight_type) VALUES ($1, $2, $3)',
      [userId, insight, 'structured_ai']
    );
  }
};

const deterministicChatFallback = ({ question, monthlyMetrics, weeklySpend, runoutDate }) => {
  const normalized = (question || '').toLowerCase();

  if (normalized.includes('spend most')) {
    const top = monthlyMetrics.topCategories[0];
    return top
      ? `This month you spent the most on ${top.category}, totaling ${formatCurrency(top.total)}.`
      : 'I need more categorized expense data to determine your top spending category this month.';
  }

  if (normalized.includes('per week')) {
    return `Your estimated weekly spending is ${formatCurrency(weeklySpend)} based on the last 4 weeks.`;
  }

  if (normalized.includes('increasing')) {
    const direction = monthlyMetrics.spendingGrowthVsLastMonth >= 0 ? 'increasing' : 'decreasing';
    return `Your spending is ${direction} ${Math.abs(monthlyMetrics.spendingGrowthVsLastMonth)}% versus last month.`;
  }

  if (normalized.includes('run out')) {
    return runoutDate
      ? `At your projected trend, your balance may run out around ${runoutDate}.`
      : 'Your balance does not run out in the current forecast horizon.';
  }

  return 'I can help with category spend, weekly spend, trend direction, and runout projection.';
};

export const generateInsights = async (userId) => {
  const metrics = await getMonthlyMetricsForAI(userId);

  const prompt = buildInsightsPrompt(metrics);
  const fallback = [
    `Your current monthly savings rate is ${metrics.savingsRate}%.`,
    `Monthly spending is ${formatCurrency(metrics.monthlyExpenses)} and changed ${metrics.spendingGrowthVsLastMonth}% vs last month.`,
    'Focus on your top spending categories for fast cost optimization.',
  ];

  const response = await callLLM(prompt, {
    maxTokens: 600,
    temperature: 0.45,
    systemPrompt: 'You are a production-grade financial insights engine.',
    fallbackText: fallback.join('\n'),
  });

  const insights = response
    .split('\n')
    .map((line) => line.replace(/^[\-•*]\s*/, '').trim())
    .filter((line) => line.length > 8)
    .slice(0, 5);

  if (!insights.length) {
    insights.push(...fallback);
  }

  await storeInsights(userId, insights);

  return {
    metrics,
    insights,
  };
};

export const getStoredInsights = async (userId) => {
  const structuredResult = await query(
    `SELECT insight_text, insight_type, created_at
     FROM insights
     WHERE user_id = $1
       AND insight_type = 'structured_ai'
     ORDER BY created_at DESC
     LIMIT 5`,
    [userId]
  );

  if (structuredResult.rows.length > 0) {
    return structuredResult.rows;
  }

  const fallbackResult = await query(
    `SELECT insight_text, insight_type, created_at
     FROM insights
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 5`,
    [userId]
  );

  return fallbackResult.rows;
};

export const handleChatQuery = async (userId, userQuestion) => {
  const sqlBacked = await maybeHandleSqlBackedQuestion(userId, userQuestion);
  if (sqlBacked) {
    return sqlBacked;
  }

  const [totals, monthlyMetrics, weeklySpend, topCategory, forecast] = await Promise.all([
    getCurrentTotals(userId),
    getMonthlyMetricsForAI(userId),
    getWeeklySpend(userId),
    getTopMonthlyCategory(userId),
    generateForecast(userId, 60),
  ]);

  const runoutDate = forecast.summary?.projectedRunoutDate || null;

  const prompt = buildChatPrompt({
    question: userQuestion,
    totals,
    monthlyMetrics,
    weeklySpend,
    runoutDate,
    topCategory,
  });

  const fallback = deterministicChatFallback({
    question: userQuestion,
    monthlyMetrics,
    weeklySpend,
    runoutDate,
  });

  const response = await callLLM(prompt, {
    maxTokens: 512,
    temperature: 0.3,
    systemPrompt: 'You are a practical finance assistant grounded in computed analytics.',
    fallbackText: fallback,
  });

  return {
    response,
    semanticMatches: [],
  };
};

export default {
  generateInsights,
  getStoredInsights,
  handleChatQuery,
};
