import { query } from './postgres.js';

export const fetchRows = async (text, params = []) => {
  const result = await query(text, params);
  return result.rows;
};

export const fetchOne = async (text, params = []) => {
  const rows = await fetchRows(text, params);
  return rows[0] || null;
};

export default {
  fetchRows,
  fetchOne,
};
