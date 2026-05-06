import OpenAI from 'openai';

const ALLOWED_METRICS = new Set(['total', 'average', 'count', 'list', 'breakdown', 'trend', 'comparison']);
const ALLOWED_TYPES = new Set(['expense', 'income', 'all']);
const ALLOWED_RANGES = new Set(['last_7_days', 'last_30_days', 'last_90_days', 'this_month', 'last_month', 'this_quarter', 'last_quarter', 'this_year', 'last_year', 'all_time']);
const ALLOWED_GROUP_BY = new Set(['category', 'merchant', 'date', null]);

const openaiClient = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const CATEGORY_ALIASES = {
  food: ['dining', 'groceries'],
  groceries: ['groceries'],
  grocery: ['groceries'],
  dining: ['dining'],
  restaurant: ['dining'],
  restaurants: ['dining'],
  utilities: ['utilities'],
  utility: ['utilities'],
  transport: ['transportation'],
  transportation: ['transportation'],
  travel: ['travel'],
  health: ['healthcare'],
  healthcare: ['healthcare'],
  rent: ['rent'],
  shopping: ['shopping'],
  entertainment: ['entertainment'],
};

const stripJsonFence = (text) => String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();

const normalizeCategories = (values, knownCategories = []) => {
  const lookup = new Map(knownCategories.map((category) => [String(category).toLowerCase(), category]));
  const normalized = [];

  for (const raw of values || []) {
    const match = lookup.get(String(raw || '').toLowerCase());
    if (match) {
      normalized.push(match);
    }
  }

  return Array.from(new Set(normalized));
};

const inferCategoriesFromQuestion = (question, knownCategories = []) => {
  const q = String(question || '').toLowerCase();
  const direct = knownCategories.filter((category) => q.includes(String(category).toLowerCase()));
  const inferred = [...direct];
  const knownByLower = new Map(knownCategories.map((category) => [String(category).toLowerCase(), category]));

  for (const [keyword, targets] of Object.entries(CATEGORY_ALIASES)) {
    if (!q.includes(keyword)) {
      continue;
    }
    for (const target of targets) {
      const match = knownByLower.get(target);
      if (match) {
        inferred.push(match);
      }
    }
  }

  return Array.from(new Set(inferred));
};

const inferCategoryTerms = (question) => {
  const q = String(question || '').toLowerCase();
  const terms = [];
  for (const keyword of Object.keys(CATEGORY_ALIASES)) {
    if (q.includes(keyword)) {
      terms.push(keyword);
    }
  }
  return Array.from(new Set(terms));
};

const buildPrompt = ({ question, knownCategories, lastIntent }) => `You are a SQL planner for a personal finance system.

Output strict JSON only, no prose.

Schema:
transactions(user_id, date, category, type, amount, description, merchant)

Known categories (must match exactly, never rename):
${knownCategories.length ? knownCategories.join(', ') : 'none'}

Context from previous turn:
${lastIntent ? JSON.stringify(lastIntent) : 'none'}

Required JSON:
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

Rules:
- Use exact known category names only in filters.categories.
- If no category match is certain, keep filters.categories empty.
- If user says only a category word, inherit dateRangeKey and transactionType from previous turn when available.
- "how much" => total, "where most/top" => breakdown, "why increase/decrease" => comparison.
- Keep limit between 1 and 50.

Question: ${question}`;

const fallbackPlan = ({ question, knownCategories, lastIntent }) => {
  const q = String(question || '').toLowerCase();
  const metric = q.includes('why') || q.includes('increase') || q.includes('decrease')
    ? 'comparison'
    : q.includes('most') || q.includes('top') || q.includes('highest')
      ? 'breakdown'
      : q.includes('list') || q.includes('show') || q.includes('find') || q.includes('search')
        ? 'list'
        : q.includes('average') || q.includes('avg')
          ? 'average'
          : q.includes('count') || q.includes('how many')
            ? 'count'
            : 'total';

  const transactionType = q.includes('income') && !q.includes('expense') && !q.includes('spend')
    ? 'income'
    : (lastIntent?.transactionType || 'expense');

  const categories = inferCategoriesFromQuestion(question, knownCategories);

  return {
    metric,
    transactionType,
    dateRangeKey: lastIntent?.dateRangeKey || 'last_30_days',
    groupBy: metric === 'breakdown' || metric === 'comparison' ? 'category' : null,
    filters: {
      categories,
      categoryTerms: categories.length ? [] : inferCategoryTerms(question),
      weekendsOnly: q.includes('weekend'),
    },
    limit: metric === 'breakdown' ? 5 : 10,
  };
};

const sanitizePlan = ({ rawPlan, knownCategories, question, lastIntent }) => {
  const fallback = fallbackPlan({ question, knownCategories, lastIntent });
  const filters = rawPlan?.filters && typeof rawPlan.filters === 'object' ? rawPlan.filters : {};

  const metric = ALLOWED_METRICS.has(rawPlan?.metric) ? rawPlan.metric : fallback.metric;
  const transactionType = ALLOWED_TYPES.has(rawPlan?.transactionType) ? rawPlan.transactionType : fallback.transactionType;
  const dateRangeKey = ALLOWED_RANGES.has(rawPlan?.dateRangeKey) ? rawPlan.dateRangeKey : fallback.dateRangeKey;
  const groupBy = ALLOWED_GROUP_BY.has(rawPlan?.groupBy ?? null) ? (rawPlan?.groupBy ?? null) : fallback.groupBy;
  const limit = Math.min(Math.max(Number(rawPlan?.limit) || fallback.limit, 1), 50);

  const rawCategories = Array.isArray(filters.categories)
    ? filters.categories
    : Array.isArray(rawPlan?.categories)
      ? rawPlan.categories
      : fallback.filters.categories;

  let categories = normalizeCategories(rawCategories, knownCategories);
  if (!categories.length) {
    categories = inferCategoriesFromQuestion(question, knownCategories);
  }

  const rawTerms = Array.isArray(filters.categoryTerms)
    ? filters.categoryTerms
    : Array.isArray(rawPlan?.categoryTerms)
      ? rawPlan.categoryTerms
      : fallback.filters.categoryTerms;

  let categoryTerms = Array.from(new Set(rawTerms.map((term) => String(term || '').trim().toLowerCase()).filter(Boolean))).slice(0, 20);
  if (!categoryTerms.length) {
    categoryTerms = inferCategoryTerms(question);
  }

  if (categories.length) {
    categoryTerms = [];
  }

  return {
    metric,
    transactionType,
    dateRangeKey,
    groupBy,
    limit,
    filters: {
      categories,
      categoryTerms,
      weekendsOnly: Boolean(filters.weekendsOnly ?? rawPlan?.weekendsOnly ?? fallback.filters.weekendsOnly),
    },
  };
};

export const buildSqlPlan = async ({ question, knownCategories = [], lastIntent = null }) => {
  const fallback = fallbackPlan({ question, knownCategories, lastIntent });

  if (!openaiClient) {
    return fallback;
  }

  try {
    const response = await openaiClient.chat.completions.create({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Return strict JSON only.' },
        { role: 'user', content: buildPrompt({ question, knownCategories, lastIntent }) },
      ],
      max_tokens: 320,
    });

    const text = response.choices?.[0]?.message?.content || '';
    const parsed = JSON.parse(stripJsonFence(text));
    return sanitizePlan({ rawPlan: parsed, knownCategories, question, lastIntent });
  } catch {
    return fallback;
  }
};

export default { buildSqlPlan };
