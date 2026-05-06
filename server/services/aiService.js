import OpenAI from 'openai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from '../db/postgres.js';
import { getMonthlyMetricsForAI, getCurrentTotals, getWeeklySpend } from './analyticsService.js';
import { generateForecast } from './forecastService.js';
import { logger } from '../utils/logger.js';
import { getRelevantDocs, buildRagPrompt, callRagLLM } from './ragService.js';

const userLastIntent = new Map();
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

const FORECAST_INTENT_TERMS = [
  'forecast', 'future', 'prediction', 'predict', 'project', 'projection',
  'run out', 'runout', 'when will i run out', 'balance runout',
];

const SQL_INTENT_TERMS = [
  'how much', 'total', 'spent', 'spend', 'income', 'expense',
  'how many', 'count', 'average', 'avg', 'list', 'show', 'find', 'search',
  'why', 'increase', 'decrease', 'most', 'top', 'highest', 'lowest', 'least', 'minimum',
];

const KNOWLEDGE_INTENT_TERMS = [
  'how to', 'tips', 'advice', 'how can i', 'ways to', 'methods to', 'strategies',
  'help me', 'guide', 'best practices', 'what should', 'how do i', 'can you help',
];

const ANALYSIS_INTENT_TERMS = [
  'why', 'increase', 'decrease', 'change', 'comparison', 'trend', 'what happened',
];

const BUDGET_INTENT_TERMS = [
  'budget', 'set budget', 'how much should', 'spending limit', 'allocate',
  'save', 'saving', 'savings', 'save money', 'cut expenses', 'reduce spending',
  'spending habits', 'overspending', 'money management',
];

const hasDateConstraintInQuestion = (question) => {
  const q = String(question || '').toLowerCase();
  return [
    'today', 'yesterday', 'this week', 'last week', 'this month', 'last month',
    'this quarter', 'last quarter', 'this year', 'last year', 'recent', 'last 7',
    'last 30', 'last 90', 'weekend', 'weekends', 'date range', 'between', 'from ', ' since ',
  ].some((term) => q.includes(term));
};

const isSavingsAdviceQuestion = (question) => {
  const q = String(question || '').toLowerCase();
  const hasSaveSignal = q.includes('save') || q.includes('saving') || q.includes('savings');
  const hasReduceSpendSignal = /(reduce|cut|lower)\s+.*(spend|spending|expense|expenses)/.test(q)
    || /(spend|spending|expense|expenses)\s+.*(reduce|cut|lower)/.test(q);
  return hasSaveSignal || hasReduceSpendSignal;
};

const inferDateRangeKeyFromQuestion = (question, metric = 'total') => {
  const q = String(question || '').toLowerCase();

  if (q.includes('last 7') || q.includes('past week') || q.includes('this week')) return 'last_7_days';
  if (q.includes('last 30') || q.includes('past month') || q.includes('recent')) return 'last_30_days';
  if (q.includes('last 90')) return 'last_90_days';
  if (q.includes('this month')) return 'this_month';
  if (q.includes('last month')) return 'last_month';
  if (q.includes('this quarter')) return 'this_quarter';
  if (q.includes('last quarter')) return 'last_quarter';
  if (q.includes('this year')) return 'this_year';
  if (q.includes('last year')) return 'last_year';

  if (metric === 'trend' || metric === 'comparison' || metric === 'list') {
    return 'last_30_days';
  }

  return 'all_time';
};

const deriveFallbackSqlPlan = (question, knownCategories = []) => {
  const q = String(normalizeQuestionText(question) || '').toLowerCase();

  let metric = 'total';
  if (q.includes('why') || q.includes('increase') || q.includes('decrease') || q.includes('compared')) {
    metric = 'comparison';
  } else if (q.includes('trend')) {
    metric = 'trend';
  } else if (q.includes('most') || q.includes('top') || q.includes('highest') || q.includes('lowest') || q.includes('least') || q.includes('minimum')) {
    metric = 'breakdown';
  } else if (q.includes('list') || q.includes('show') || q.includes('recent')) {
    metric = 'list';
  } else if (q.includes('average') || q.includes('avg')) {
    metric = 'average';
  } else if (q.includes('how many') || q.includes('count')) {
    metric = 'count';
  }

  const mentionsIncome = q.includes('income') && !q.includes('expense') && !q.includes('spend');
  const mentionsAll = q.includes('all transactions') || q.includes('all activity');
  const transactionType = mentionsAll ? 'all' : mentionsIncome ? 'income' : 'expense';

  const categories = normalizeCategoriesToKnown(resolveCategoriesFromQuestion(q), knownCategories);
  const categoryTerms = resolveSearchTermsFromQuestion(q);

  return {
    metric,
    transactionType,
    dateRangeKey: inferDateRangeKeyFromQuestion(q, metric),
    groupBy: metric === 'breakdown' ? 'category' : null,
    rankingDirection: (q.includes('lowest') || q.includes('least') || q.includes('minimum')) ? 'asc' : 'desc',
    hasUserDateConstraint: hasDateConstraintInQuestion(q),
    weekendsOnly: q.includes('weekend'),
    categories,
    categoryTerms,
    limit: metric === 'breakdown' ? 5 : 10,
  };
};

const classifyIntent = (question, hasLastIntent = false) => {
  const normalized = normalizeQuestionText(question);
  const q = String(normalized || '').toLowerCase().trim();

  if (!q) {
    return 'chat';
  }

  if (FORECAST_INTENT_TERMS.some((term) => q.includes(term))) {
    return 'forecast';
  }

  const words = q.split(/\s+/).filter(Boolean);
  const hasCategoryKeyword = resolveCategoriesFromQuestion(q).length > 0
    || resolveSearchTermsFromQuestion(q).length > 0;
  const hasSqlKeyword = SQL_INTENT_TERMS.some((term) => q.includes(term));
  const singleWordFollowup = words.length === 1 && hasLastIntent && hasCategoryKeyword;

  if (hasSqlKeyword || hasCategoryKeyword || singleWordFollowup) {
    return 'sql';
  }

  return 'chat';
};

const detectIntent = (question) => {
  const normalized = normalizeQuestionText(question);
  const q = String(normalized || '').toLowerCase().trim();

  if (!q) {
    return 'chat';
  }

  if (FORECAST_INTENT_TERMS.some((term) => q.includes(term))) {
    return 'forecast';
  }

  if (ANALYSIS_INTENT_TERMS.some((term) => q.includes(term))
    && (q.includes('spending') || q.includes('expenses') || q.includes('money'))) {
    return 'analysis';
  }

  if (isSavingsAdviceQuestion(q) && /\b(i|my|me)\b/.test(q)) {
    return 'hybrid';
  }

  if (BUDGET_INTENT_TERMS.some((term) => q.includes(term))) {
    return 'budget';
  }

  if (KNOWLEDGE_INTENT_TERMS.some((term) => q.includes(term))) {
    const hasSqlContext = SQL_INTENT_TERMS.some((term) => q.includes(term))
      || resolveCategoriesFromQuestion(q).length > 0
      || resolveSearchTermsFromQuestion(q).length > 0;
    const hasSpendingContext = q.includes('spend')
      || q.includes('expense')
      || q.includes('more')
      || q.includes('less')
      || q.includes('too much')
      || q.includes('expensive')
      || q.includes('over budget');
    const hasPersonalContext = /\b(i|my|me)\b/.test(q);

    if (hasSqlContext && hasSpendingContext && hasPersonalContext) {
      return 'hybrid';
    }

    return 'knowledge';
  }

  const words = q.split(/\s+/).filter(Boolean);
  const hasCategoryKeyword = resolveCategoriesFromQuestion(q).length > 0
    || resolveSearchTermsFromQuestion(q).length > 0;
  const hasSqlKeyword = SQL_INTENT_TERMS.some((term) => q.includes(term));

  if (hasSqlKeyword || hasCategoryKeyword) {
    return 'sql';
  }

  return 'chat';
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

  const hasExplicitDateHint = hasDateConstraintInQuestion(q);

  const dateRangeKey = DATE_RANGE_BY_KEY[rawPlan?.dateRangeKey]
    ? rawPlan.dateRangeKey
    : hasExplicitDateHint
      ? 'last_30_days'
      : 'all_time';
  const weekendsOnly = Boolean(rawFilters.weekendsOnly ?? rawPlan?.weekendsOnly);

  let limit = Math.min(Math.max(Number(rawPlan?.limit) || 10, 1), 50);
  if (metric === 'breakdown' || q.includes('most') || q.includes('top') || q.includes('highest')) {
    limit = Math.min(limit, 5);
  }

  const rankingDirection = (rawPlan?.rankingDirection === 'asc' || rawPlan?.rankingDirection === 'desc')
    ? rawPlan.rankingDirection
    : (q.includes('lowest') || q.includes('least') || q.includes('minimum'))
      ? 'asc'
      : 'desc';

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
    rankingDirection,
    hasUserDateConstraint: hasExplicitDateHint,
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
  "rankingDirection": "asc|desc",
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
- Default dateRangeKey = "all_time" unless the question clearly asks for a recent or relative time range.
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
- If user asks "lowest/least/minimum", set rankingDirection = "asc".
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

const executeSqlPlan = async (userId, question, plan) => {
  const dateRange = DATE_RANGE_BY_KEY[plan.dateRangeKey] || DATE_RANGE_BY_KEY.last_30_days;
  const { where, params } = buildWhereForPlan(dateRange, plan, userId);
  const canBroadenRange = !plan.hasUserDateConstraint;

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
      if (canBroadenRange && plan.dateRangeKey !== 'all_time') {
        return executeSqlPlan(userId, question, { ...plan, dateRangeKey: 'all_time', hasUserDateConstraint: true });
      }
      return {
        response: 'No transactions found',
        semanticMatches: [],
      };
    }

    const preview = rowsResult.rows
      .slice(0, 5)
      .map((row) => `${new Date(row.date).toISOString().split('T')[0]} | ${row.category} | ${formatCurrency(row.amount)} | ${row.description || row.merchant || 'n/a'}`)
      .join('\n');

    return {
      response: `Found ${rowsResult.rows.length} transactions in ${dateRange.label}.\n${preview}`,
      semanticMatches: [],
    };
  }

  if (plan.metric === 'breakdown') {
    const groupField = plan.groupBy === 'merchant' ? 'merchant' : 'category';
    const sortDirection = plan.rankingDirection === 'asc' ? 'ASC' : 'DESC';
    params.push(plan.limit);
    const breakdownResult = await query(
      `SELECT
        COALESCE(NULLIF(TRIM(${groupField}), ''), 'Unspecified') AS bucket,
        COALESCE(SUM(amount), 0) AS total_amount,
        COUNT(*) AS transaction_count
       FROM transactions
       WHERE ${where.join(' AND ')}
       GROUP BY bucket
       ORDER BY total_amount ${sortDirection}
       LIMIT $${params.length}`,
      params
    );

    if (!breakdownResult.rows.length) {
      if (canBroadenRange && plan.dateRangeKey !== 'all_time') {
        return executeSqlPlan(userId, question, { ...plan, dateRangeKey: 'all_time', hasUserDateConstraint: true });
      }
      return {
        response: 'No transactions found',
        semanticMatches: [],
      };
    }

    const top = breakdownResult.rows[0];
    const summary = breakdownResult.rows
      .slice(0, 3)
      .map((row) => `${row.bucket}: ${formatCurrency(row.total_amount)} (${row.transaction_count} txns)`)
      .join('; ');

    if (plan.rankingDirection === 'asc') {
      return {
        response: `Lowest spending categories for ${dateRange.label}: you spent the least on ${top.bucket} with ${formatCurrency(top.total_amount)} across ${top.transaction_count} transactions. Lowest categories: ${summary}.`,
        semanticMatches: [],
      };
    }

    return {
      response: `Category breakdown for ${dateRange.label}: you spent the most on ${top.bucket} with ${formatCurrency(top.total_amount)} across ${top.transaction_count} transactions. Top categories: ${summary}.`,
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
      if (canBroadenRange && plan.dateRangeKey !== 'last_90_days') {
        return executeSqlPlan(userId, question, { ...plan, dateRangeKey: 'last_90_days', hasUserDateConstraint: true });
      }
      return {
        response: 'No transactions found',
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
      response: `Spending ${direction} over ${dateRange.label}${pct === null ? '' : ` by ${Math.abs(pct).toFixed(1)}%`} (first half ${formatCurrency(firstHalf)} vs second half ${formatCurrency(secondHalf)}). Recent days: ${recent}.`,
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
      if (canBroadenRange && plan.dateRangeKey !== 'last_90_days') {
        return executeSqlPlan(userId, question, { ...plan, dateRangeKey: 'last_90_days', hasUserDateConstraint: true });
      }
      return {
        response: 'No transactions found',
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
      response: `Expense trend analysis (compared periods): expenses ${direction} from ${formatCurrency(previousTotal)} (${previousDateRange.label}) to ${formatCurrency(currentTotal)} (${dateRange.label})${pct === null ? '' : `, a ${Math.abs(pct).toFixed(1)}% change`}. Top categories in ${dateRange.label}: ${driverSummary}.`,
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
    if (canBroadenRange && plan.dateRangeKey !== 'all_time') {
      return executeSqlPlan(userId, question, { ...plan, dateRangeKey: 'all_time', hasUserDateConstraint: true });
    }
    return {
      response: 'No transactions found',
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

  if (plan.categories.length) {
    return {
      response: `You spent ${formatCurrency(totalAmount)} on ${plan.categories.join(', ')} in ${dateRange.label} across ${transactionCount} transactions.${scopeSummary}`,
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

  const lastIntent = userLastIntent.get(userId);

  if (classifyIntent(normalizedQuestion, Boolean(lastIntent)) !== 'sql') {
    return null;
  }

  let enrichedQuestion = normalizedQuestion;
  if (normalizedQuestion.split(' ').length === 1 && lastIntent) {
    enrichedQuestion = `How much did I spend on ${normalizedQuestion} in ${lastIntent.dateRangeKey.replace(/_/g, ' ')}`;
  }
  const knownCategories = await getKnownCategoriesForUser(userId);

  const plannerPrompt = buildSqlPlannerPrompt(enrichedQuestion, knownCategories);

  const rawPlanText = await callLLM(plannerPrompt, {
    maxTokens: 200,
    temperature: 0,
    systemPrompt: 'Return ONLY JSON.',
  });

  let parsedPlan;
  try {
    parsedPlan = JSON.parse(stripJsonFence(rawPlanText));
  } catch {
    logger.warn('SQL planner returned invalid JSON, using deterministic fallback plan');
    parsedPlan = deriveFallbackSqlPlan(enrichedQuestion, knownCategories);
  }

  const plan = sanitizePlan(parsedPlan, enrichedQuestion, knownCategories);

  userLastIntent.set(userId, {
    dateRangeKey: plan.dateRangeKey,
    transactionType: plan.transactionType,
    categories: plan.categories,
  });

  return executeSqlPlan(userId, enrichedQuestion, plan);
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

const buildSavingsAdviceResponse = ({ sqlSummary, monthlyMetrics, weeklySpend }) => {
  const topCategories = monthlyMetrics.topCategories || [];
  const discretionaryCategories = topCategories.filter((item) => {
    const name = String(item.category || '').toLowerCase();
    return !['rent', 'mortgage', 'utilities', 'insurance'].includes(name);
  });

  const targetCategory = discretionaryCategories[0] || topCategories[0] || null;
  const lines = [];

  if (sqlSummary) {
    lines.push(sqlSummary);
  }

  lines.push('Savings tips based on your spending:');

  if (monthlyMetrics.savingsRate < 10) {
    lines.push('- Your savings rate is low, so start by setting an automatic transfer on payday, even if it is a small amount.');
  } else {
    lines.push('- Your savings rate is already decent, so protect it by keeping discretionary spending under a weekly cap.');
  }

  if (targetCategory) {
    lines.push(`- Your best place to cut is ${targetCategory.category}, which is currently ${formatCurrency(targetCategory.total)}. Set a smaller cap there first.`);
  }

  if (weeklySpend > 0) {
    lines.push(`- Your weekly spending is about ${formatCurrency(weeklySpend)}, so review the largest purchases from the last 7 days and remove one recurring leak.`);
  }

  if (monthlyMetrics.spendingGrowthVsLastMonth > 0) {
    lines.push(`- Spending is up ${monthlyMetrics.spendingGrowthVsLastMonth}% versus last month, so pause non-essential purchases until that trend flattens.`);
  } else if (monthlyMetrics.spendingGrowthVsLastMonth < 0) {
    lines.push(`- Spending is down ${Math.abs(monthlyMetrics.spendingGrowthVsLastMonth)}% versus last month, so keep the same controls in place.`);
  }

  lines.push('- A simple rule that works well is to save first, then spend from the remainder instead of trying to save what is left over.');

  return lines.join('\n');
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
  const lastIntent = userLastIntent.get(userId);
  const newIntent = detectIntent(userQuestion);

  if (newIntent === 'forecast') {
    const forecast = await generateForecast(userId, 60);
    if (!forecast.forecasts?.length) {
      return {
        response: forecast.message || 'No transactions found',
        semanticMatches: [],
      };
    }

    const projectedRunoutDate = forecast.summary?.projectedRunoutDate;
    const runoutText = projectedRunoutDate
      ? ` Your balance may run out around ${projectedRunoutDate}.`
      : ' Your balance does not run out in the current forecast horizon.';

    return {
      response: `Forecast for the next 60 days (projected monthly trend): current balance ${formatCurrency(forecast.currentBalance)}, average daily income ${formatCurrency(forecast.avgDailyIncome)}, average daily expenses ${formatCurrency(forecast.avgDailyExpenses)}, and net daily change ${formatCurrency(forecast.avgDailyChange)}.${runoutText}`,
      semanticMatches: [],
    };
  }

  if (newIntent === 'sql') {
    const sqlBacked = await maybeHandleSqlBackedQuestion(userId, userQuestion);
    if (sqlBacked) {
      return sqlBacked;
    }
  }

  if (newIntent === 'knowledge') {
    const docs = await getRelevantDocs(userQuestion, 5);
    if (!docs.length) {
      return {
        response: [
          'Here are practical ways to save money:',
          '1. Track the 3 biggest spending categories and set a weekly cap for each one.',
          '2. Automate a fixed transfer to savings on payday, even if it is small.',
          '3. Cut one recurring expense you do not use often, like a subscription or delivery fee.',
          '4. Use a 24-hour wait before any non-essential purchase over your personal limit.',
          '5. Review expenses weekly so small leaks do not turn into monthly overspending.',
        ].join('\n'),
        semanticMatches: [],
        source: 'fallback',
      };
    }

    const ragPrompt = buildRagPrompt(userQuestion, docs);
    const ragResponse = await callRagLLM(ragPrompt, callLLM);
    const sourceNames = Array.from(new Set(docs.map((doc) => doc.metadata?.source).filter(Boolean)));
    const sourceSuffix = sourceNames.length ? `\n\nSources: ${sourceNames.join(', ')}` : '';

    return {
      response: /source/i.test(ragResponse) ? ragResponse : `${ragResponse}${sourceSuffix}`,
      semanticMatches: [],
      source: 'rag',
    };
  }

  if (newIntent === 'hybrid') {
    const sqlBacked = await maybeHandleSqlBackedQuestion(userId, userQuestion);
    const docs = await getRelevantDocs(userQuestion, 3);

    if (!sqlBacked && !docs.length) {
      return {
        response: 'I couldn\'t find relevant spending data or advice to answer this question.',
        semanticMatches: [],
      };
    }

    let sqlContext = '';
    if (sqlBacked) {
      sqlContext = `\n\nYour spending data:\n${sqlBacked.response}\n`;
    }

    let adviceContext = '';
    if (docs.length) {
      const ragPrompt = buildRagPrompt(userQuestion, docs);
      const ragAdvice = await callRagLLM(ragPrompt, callLLM);
      const sourceNames = Array.from(new Set(docs.map((doc) => doc.metadata?.source).filter(Boolean)));
      const sourceSuffix = sourceNames.length ? `\nSources: ${sourceNames.join(', ')}` : '';
      adviceContext = `\n\nFinancial advice:\n${/source/i.test(ragAdvice) ? ragAdvice : `${ragAdvice}${sourceSuffix}`}`;
    } else {
      const [monthlyMetrics, weeklySpend] = await Promise.all([
        getMonthlyMetricsForAI(userId),
        getWeeklySpend(userId),
      ]);

      adviceContext = `\n\nFinancial advice:\n${buildSavingsAdviceResponse({
        monthlyMetrics,
        weeklySpend,
      })}`;
    }

    return {
      response: sqlContext + adviceContext,
      semanticMatches: [],
      source: 'hybrid',
    };
  }

  if (newIntent === 'analysis') {
    const sqlBacked = await maybeHandleSqlBackedQuestion(userId, userQuestion);
    if (sqlBacked) {
      return sqlBacked;
    }
  }

  if (newIntent === 'budget') {
    const docs = await getRelevantDocs('budgeting spending allocation guidelines', 3);
    const [monthlyMetrics, weeklySpend] = await Promise.all([
      getMonthlyMetricsForAI(userId),
      getWeeklySpend(userId),
    ]);

    if (docs.length) {
      const ragPrompt = buildRagPrompt(userQuestion, docs);
      const budgetAdvice = await callRagLLM(ragPrompt, callLLM);
      const sourceNames = Array.from(new Set(docs.map((doc) => doc.metadata?.source).filter(Boolean)));
      const sourceSuffix = sourceNames.length ? `\n\nSources: ${sourceNames.join(', ')}` : '';
      return {
        response: `Recommended budget guidance:\n${/source/i.test(budgetAdvice) ? budgetAdvice : `${budgetAdvice}${sourceSuffix}`}\n\n${buildSavingsAdviceResponse({ monthlyMetrics, weeklySpend })}`,
        semanticMatches: [],
        source: 'rag',
      };
    }

    return {
      response: buildSavingsAdviceResponse({ monthlyMetrics, weeklySpend }),
      semanticMatches: [],
      source: 'fallback',
    };
  }

  const [totals, monthlyMetrics, weeklySpend, topCategory, forecast] = await Promise.all([
    getCurrentTotals(userId),
    getMonthlyMetricsForAI(userId),
    getWeeklySpend(userId),
    getTopMonthlyCategory(userId),
    generateForecast(userId, 60),
  ]);

  const runoutDate = forecast.summary?.projectedRunoutDate || null;

  if (/\b(feature|features|what can you do|help)\b/i.test(String(userQuestion || ''))) {
    return {
      response: 'I can help with spending insights, category breakdowns, trend analysis, forecasting, and document-based financial tips. Ask me things like "How much did I spend on groceries?", "Why did expenses change?", or "How can I save money?"',
      semanticMatches: [],
    };
  }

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
  detectIntent,
};
