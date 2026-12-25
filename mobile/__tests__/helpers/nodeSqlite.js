const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

/** The part of op-sqlite's connection that the app uses. */
function openNodeDatabase() {
  const db = new DatabaseSync(':memory:');
  const executeSync = (sql, params = []) => {
    const statement = db.prepare(sql);
    if (statement.columns().length > 0) return { rows: statement.all(...params).map(r => ({ ...r })) };
    statement.run(...params);
    return { rows: [] };
  };
  const execute = async (sql, params) => executeSync(sql, params);
  let last = Promise.resolve();
  return {
    execute,
    executeSync,
    transaction(work) {
      const run = async () => {
        db.exec('BEGIN');
        try {
          await work({ execute });
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      };
      const result = last.then(run);
      last = result.catch(() => {});
      return result;
    },
  };
}

module.exports = { openNodeDatabase };
