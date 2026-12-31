// Only batches omit repeated years. Expand just the selected jurisdiction.
// Return a new object so concurrent requests can share a cached batch safely.
export function expandCalendar(data) {
  if (data?.packed !== 1 || data.labelVersion !== 2)
    throw Error("Incompatible calendar batch");
  const { packed, years, ...rest } = data;
  const expanded = {};
  for (const [year, annual] of Object.entries(years)) {
    const days = {};
    for (const [md, index] of Object.entries(annual.days)) {
      if (
        !/^\d\d-\d\d$/.test(md) ||
        !Number.isInteger(index) ||
        !data.labels[index]
      )
        throw Error("Invalid calendar record");
      days[year + "-" + md] = index;
    }
    expanded[year] = { ...annual, days };
  }
  return { ...rest, years: expanded };
}
