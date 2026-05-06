const DATE_RANGE = {
  last_7_days: { startExpr: "CURRENT_DATE - INTERVAL '7 days'", endExpr: "CURRENT_DATE + INTERVAL '1 day'", label: 'last 7 days' },
  last_30_days: { startExpr: "CURRENT_DATE - INTERVAL '30 days'", endExpr: "CURRENT_DATE + INTERVAL '1 day'", label: 'last 30 days' },
  last_90_days: { startExpr: "CURRENT_DATE - INTERVAL '90 days'", endExpr: "CURRENT_DATE + INTERVAL '1 day'", label: 'last 90 days' },
  this_month: { startExpr: "date_trunc('month', CURRENT_DATE)", endExpr: "date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'", label: 'this month' },
  last_month: { startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'", endExpr: "date_trunc('month', CURRENT_DATE)", label: 'last month' },
  this_quarter: { startExpr: "date_trunc('quarter', CURRENT_DATE)", endExpr: "date_trunc('quarter', CURRENT_DATE) + INTERVAL '3 months'", label: 'this quarter' },
  last_quarter: { startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'", endExpr: "date_trunc('quarter', CURRENT_DATE)", label: 'last quarter' },
  this_year: { startExpr: "date_trunc('year', CURRENT_DATE)", endExpr: "date_trunc('year', CURRENT_DATE) + INTERVAL '1 year'", label: 'this year' },
  last_year: { startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'", endExpr: "date_trunc('year', CURRENT_DATE)", label: 'last year' },
  all_time: { startExpr: "DATE '1970-01-01'", endExpr: "CURRENT_DATE + INTERVAL '1 day'", label: 'all time' },
};

const PREVIOUS_RANGE = {
  last_7_days: { startExpr: "CURRENT_DATE - INTERVAL '14 days'", endExpr: "CURRENT_DATE - INTERVAL '7 days'", label: 'previous 7 days' },
  last_30_days: { startExpr: "CURRENT_DATE - INTERVAL '60 days'", endExpr: "CURRENT_DATE - INTERVAL '30 days'", label: 'previous 30 days' },
  last_90_days: { startExpr: "CURRENT_DATE - INTERVAL '180 days'", endExpr: "CURRENT_DATE - INTERVAL '90 days'", label: 'previous 90 days' },
  this_month: { startExpr: "date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'", endExpr: "date_trunc('month', CURRENT_DATE)", label: 'last month' },
  this_quarter: { startExpr: "date_trunc('quarter', CURRENT_DATE) - INTERVAL '3 months'", endExpr: "date_trunc('quarter', CURRENT_DATE)", label: 'last quarter' },
  this_year: { startExpr: "date_trunc('year', CURRENT_DATE) - INTERVAL '1 year'", endExpr: "date_trunc('year', CURRENT_DATE)", label: 'last year' },
};

const buildWhereClause = ({ userId, rangeKey, transactionType, filters }) => {
  const range = DATE_RANGE[rangeKey] || DATE_RANGE.last_30_days;
  const params = [userId];
  const where = ['user_id = $1', `date >= ${range.startExpr}`, `date < ${range.endExpr}`];

  if (transactionType !== 'all') {
    where.push(`type = '${transactionType}'`);
  }

  if (filters.categories?.length) {
    params.push(filters.categories.map((category) => String(category).toLowerCase()));
    where.push(`LOWER(TRIM(COALESCE(category, ''))) = ANY($${params.length}::text[])`);
  }

  if (filters.categoryTerms?.length) {
    params.push(filters.categoryTerms.map((term) => `%${String(term).toLowerCase()}%`));
    const idx = params.length;
    where.push(`(
      LOWER(COALESCE(category, '')) LIKE ANY($${idx}::text[])
      OR LOWER(COALESCE(description, '')) LIKE ANY($${idx}::text[])
      OR LOWER(COALESCE(merchant, '')) LIKE ANY($${idx}::text[])
    )`);
  }

  if (filters.weekendsOnly) {
    where.push('EXTRACT(DOW FROM date) IN (0, 6)');
  }

  return { where, params, rangeLabel: range.label };
};

const runBasicAggregate = async ({ queryFn, where, params }) => {
  const sql = `SELECT COALESCE(SUM(amount), 0) AS total_amount, COALESCE(AVG(amount), 0) AS average_amount, COUNT(*) AS transaction_count FROM transactions WHERE ${where.join(' AND ')}`;
  const result = await queryFn(sql, params);
  return { sql, params, rows: result.rows };
};

export const executeSqlPlan = async ({ queryFn, userId, plan }) => {
  const { where, params, rangeLabel } = buildWhereClause({
    userId,
    rangeKey: plan.dateRangeKey,
    transactionType: plan.transactionType,
    filters: plan.filters,
  });

  if (plan.metric === 'list') {
    const listParams = [...params, plan.limit];
    const sql = `SELECT id, date, category, type, amount, description, merchant FROM transactions WHERE ${where.join(' AND ')} ORDER BY date DESC LIMIT $${listParams.length}`;
    const result = await queryFn(sql, listParams);
    return { metric: plan.metric, rangeLabel, sql, params: listParams, rows: result.rows };
  }

  if (plan.metric === 'breakdown') {
    const groupField = plan.groupBy === 'merchant' ? 'merchant' : 'category';
    const breakdownParams = [...params, plan.limit];
    const sql = `SELECT COALESCE(NULLIF(TRIM(${groupField}), ''), 'Unspecified') AS bucket, COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS transaction_count FROM transactions WHERE ${where.join(' AND ')} GROUP BY bucket ORDER BY total_amount DESC LIMIT $${breakdownParams.length}`;
    const result = await queryFn(sql, breakdownParams);
    return { metric: plan.metric, rangeLabel, sql, params: breakdownParams, rows: result.rows };
  }

  if (plan.metric === 'trend') {
    const sql = `SELECT date::date AS period, COALESCE(SUM(amount), 0) AS total_amount FROM transactions WHERE ${where.join(' AND ')} GROUP BY period ORDER BY period ASC`;
    const result = await queryFn(sql, params);
    return { metric: plan.metric, rangeLabel, sql, params, rows: result.rows };
  }

  if (plan.metric === 'comparison') {
    const currentSql = `SELECT COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS transaction_count FROM transactions WHERE ${where.join(' AND ')}`;
    const current = await queryFn(currentSql, params);

    const previousRange = PREVIOUS_RANGE[plan.dateRangeKey] || PREVIOUS_RANGE.last_30_days;
    const previousWhereBundle = buildWhereClause({
      userId,
      rangeKey: plan.dateRangeKey,
      transactionType: plan.transactionType,
      filters: plan.filters,
    });
    const patchedPreviousWhere = previousWhereBundle.where
      .map((clause) => clause.replace(DATE_RANGE[plan.dateRangeKey]?.startExpr || DATE_RANGE.last_30_days.startExpr, previousRange.startExpr))
      .map((clause) => clause.replace(DATE_RANGE[plan.dateRangeKey]?.endExpr || DATE_RANGE.last_30_days.endExpr, previousRange.endExpr));

    const previousSql = `SELECT COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS transaction_count FROM transactions WHERE ${patchedPreviousWhere.join(' AND ')}`;
    const previous = await queryFn(previousSql, previousWhereBundle.params);

    return {
      metric: plan.metric,
      rangeLabel,
      previousRangeLabel: previousRange.label,
      sql: { currentSql, previousSql },
      params: { current: params, previous: previousWhereBundle.params },
      rows: {
        current: current.rows[0] || { total_amount: 0, transaction_count: 0 },
        previous: previous.rows[0] || { total_amount: 0, transaction_count: 0 },
      },
    };
  }

  const aggregate = await runBasicAggregate({ queryFn, where, params });
  return {
    metric: plan.metric,
    rangeLabel,
    sql: aggregate.sql,
    params: aggregate.params,
    rows: aggregate.rows,
  };
};

export default { executeSqlPlan };
