const currency = (value) => `$${Number(value || 0).toFixed(2)}`;

const categoryScopeText = (plan) => {
  if (plan.filters?.categories?.length) {
    return ` for ${plan.filters.categories.join(', ')}`;
  }
  return '';
};

export const generateResponse = ({ plan, sqlResult }) => {
  if (!sqlResult) {
    return 'No transactions found';
  }

  if (plan.metric === 'list') {
    if (!sqlResult.rows?.length) {
      return 'No transactions found';
    }
    const preview = sqlResult.rows
      .slice(0, 5)
      .map((row) => `${new Date(row.date).toISOString().split('T')[0]} | ${row.category} | ${currency(row.amount)} | ${row.description || row.merchant || 'n/a'}`)
      .join('\n');
    return `Found ${sqlResult.rows.length} transactions in ${sqlResult.rangeLabel}${categoryScopeText(plan)}.\n${preview}`;
  }

  if (plan.metric === 'breakdown') {
    if (!sqlResult.rows?.length) {
      return 'No transactions found';
    }
    const top = sqlResult.rows[0];
    const summary = sqlResult.rows
      .slice(0, 3)
      .map((row) => `${row.bucket} ${currency(row.total_amount)}`)
      .join(', ');
    return `You spent the most on ${top.bucket} in ${sqlResult.rangeLabel}: ${currency(top.total_amount)} across ${top.transaction_count} transactions. Top buckets: ${summary}.`;
  }

  if (plan.metric === 'trend') {
    if (!sqlResult.rows?.length) {
      return 'No transactions found';
    }
    const totals = sqlResult.rows.map((row) => Number(row.total_amount || 0));
    const midpoint = Math.max(1, Math.floor(totals.length / 2));
    const firstHalf = totals.slice(0, midpoint).reduce((sum, value) => sum + value, 0);
    const secondHalf = totals.slice(midpoint).reduce((sum, value) => sum + value, 0);
    const delta = secondHalf - firstHalf;
    const direction = delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'stayed flat';
    const pct = firstHalf > 0 ? `${Math.abs((delta / firstHalf) * 100).toFixed(1)}%` : null;
    return `Spending ${direction} in ${sqlResult.rangeLabel}${pct ? ` by ${pct}` : ''} (${currency(firstHalf)} vs ${currency(secondHalf)}).`;
  }

  if (plan.metric === 'comparison') {
    const current = Number(sqlResult.rows?.current?.total_amount || 0);
    const previous = Number(sqlResult.rows?.previous?.total_amount || 0);
    const currentCount = Number(sqlResult.rows?.current?.transaction_count || 0);

    if (!currentCount && previous === 0) {
      return 'No transactions found';
    }

    const delta = current - previous;
    const direction = delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'stayed flat';
    const pct = previous > 0 ? `${Math.abs((delta / previous) * 100).toFixed(1)}%` : null;
    return `Your ${plan.transactionType} spending ${direction} from ${currency(previous)} (${sqlResult.previousRangeLabel}) to ${currency(current)} (${sqlResult.rangeLabel})${pct ? `, a ${pct} change` : ''}.`;
  }

  const row = sqlResult.rows?.[0];
  if (!row || Number(row.transaction_count || 0) === 0) {
    return 'No transactions found';
  }

  if (plan.metric === 'count') {
    return `You have ${Number(row.transaction_count)} matching transactions in ${sqlResult.rangeLabel}${categoryScopeText(plan)}.`;
  }

  if (plan.metric === 'average') {
    return `Average transaction in ${sqlResult.rangeLabel}${categoryScopeText(plan)} is ${currency(row.average_amount)} across ${Number(row.transaction_count)} transactions.`;
  }

  return `Total ${plan.transactionType === 'all' ? '' : `${plan.transactionType} `}amount in ${sqlResult.rangeLabel}${categoryScopeText(plan)} is ${currency(row.total_amount)} across ${Number(row.transaction_count)} transactions.`;
};

export default { generateResponse };
