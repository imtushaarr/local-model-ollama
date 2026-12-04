/** SQL list for CHECK constraints, e.g. `'a', 'b'`. */
export const sqlList = (values: readonly string[]) =>
  values.map((value) => `'${value}'`).join(', ');
