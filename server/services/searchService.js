import { query } from '../db/postgres.js';

const sqlSearch = async (userId, text, limit) => {
  const terms = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);

  if (!terms.length) {
    return [];
  }

  const params = [userId];
  const scoreClauses = [];
  const whereClauses = [];

  terms.forEach((term) => {
    const likeValue = `%${term}%`;
    params.push(likeValue);
    const index = params.length;
    const matchClause = `(COALESCE(description, '') ILIKE $${index} OR COALESCE(category, '') ILIKE $${index} OR COALESCE(merchant, '') ILIKE $${index})`;
    whereClauses.push(matchClause);
    scoreClauses.push(`CASE WHEN ${matchClause} THEN 1 ELSE 0 END`);
  });

  params.push(limit);
  const limitIndex = params.length;

  const result = await query(
    `SELECT
      id,
      date,
      category,
      type,
      amount,
      description,
      merchant,
      (${scoreClauses.join(' + ')}) AS match_score
     FROM transactions
     WHERE user_id = $1
       AND (${whereClauses.join(' OR ')})
     ORDER BY match_score DESC, date DESC
     LIMIT $${limitIndex}`,
    params
  );

  return result.rows;
};

export const semanticSearchTransactions = async (userId, text, limit = 10) => {
  return sqlSearch(userId, text, limit);
};

export default { semanticSearchTransactions };
