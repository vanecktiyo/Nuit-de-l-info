async function loadDirectory(databasePath) {
  const { DatabaseSync } = await import('node:sqlite');
  const database = new DatabaseSync(databasePath, { readOnly: true });

  try {
    database.exec('BEGIN');
    const customers = database.prepare(`
      SELECT id, company_name AS company, region_id AS regionId
      FROM customers
      WHERE active = 1
      ORDER BY company_name, id
    `).all();
    const regionName = database.prepare('SELECT name FROM regions WHERE id = ?');

    const directory = customers.map(({ id, company, regionId }) => ({
      id,
      company,
      region: regionName.get(regionId)?.name ?? null,
    }));
    database.exec('COMMIT');
    return directory;
  } finally {
    database.close();
  }
}

async function main() {
  const [, , databasePath] = process.argv;
  if (!databasePath) {
    throw new Error('Usage: node customer-directory.js <customers.db>');
  }

  console.log(JSON.stringify(await loadDirectory(databasePath), null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
