const FOLLOW_UP_WORDS = new Set(['it', 'that', 'those', 'this', 'same', 'again']);
const FORECAST_TERMS = new Set(['forecast', 'future', 'prediction', 'predict', 'project', 'projection', 'runout', 'run', 'out']);

const normalizeWord = (word) => String(word || '').toLowerCase().replace(/[^a-z]/g, '');

const isForecastQuestion = (text) => {
  const words = String(text || '').trim().split(/\s+/).map(normalizeWord).filter(Boolean);
  if (!words.length) {
    return false;
  }
  return words.some((word) => FORECAST_TERMS.has(word));
};

const prettifyRange = (dateRangeKey) => String(dateRangeKey || 'last_30_days').replace(/_/g, ' ');

const isShortFollowUp = (text) => {
  const words = String(text || '').trim().split(/\s+/).map(normalizeWord).filter(Boolean);
  if (!words.length) {
    return false;
  }
  if (words.length === 1) {
    return true;
  }
  return words.length <= 5 && words.every((word) => FOLLOW_UP_WORDS.has(word));
};

const detectCategories = (text, knownCategories = []) => {
  const lower = String(text || '').toLowerCase();
  return knownCategories.filter((category) => lower.includes(String(category || '').toLowerCase()));
};

export const resolveContext = ({ question, lastIntent, knownCategories = [] }) => {
  const normalizedQuestion = String(question || '').trim();
  const forecastQuestion = isForecastQuestion(normalizedQuestion);
  const shortFollowUp = isShortFollowUp(normalizedQuestion);
  const detectedCategories = detectCategories(normalizedQuestion, knownCategories);

  if (!shortFollowUp || forecastQuestion) {
    return {
      question: normalizedQuestion,
      carryIntent: {
        dateRangeKey: lastIntent?.dateRangeKey,
        transactionType: lastIntent?.transactionType,
        categories: detectedCategories.length ? detectedCategories : undefined,
      },
      wasExpanded: false,
    };
  }

  const inheritedRange = lastIntent?.dateRangeKey || 'last_30_days';
  const inheritedType = lastIntent?.transactionType || 'expense';
  const inheritedCategories = detectedCategories.length
    ? detectedCategories
    : Array.isArray(lastIntent?.categories)
      ? lastIntent.categories
      : [];

  const categoryPhrase = inheritedCategories.length ? inheritedCategories.join(', ') : normalizedQuestion;
  const expandedQuestion = `How much did I ${inheritedType === 'income' ? 'earn' : 'spend'} on ${categoryPhrase} in ${prettifyRange(inheritedRange)}?`;

  return {
    question: expandedQuestion,
    carryIntent: {
      dateRangeKey: inheritedRange,
      transactionType: inheritedType,
      categories: inheritedCategories,
    },
    wasExpanded: true,
    originalQuestion: normalizedQuestion,
  };
};

export default { resolveContext };
