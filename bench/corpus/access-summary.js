async function summarizeAccessLog(filePath) {
  const { readFile } = await import('node:fs/promises');
  const content = await readFile(filePath, 'utf8');
  const totals = new Map();

  for (const line of content.split(/\r\n|\n|\r/)) {
    if (line.trim() === '') {
      continue;
    }

    const { status } = JSON.parse(line);
    totals.set(status, (totals.get(status) ?? 0) + 1);
  }

  return Object.fromEntries(totals);
}

async function main() {
  const [, , filePath] = process.argv;
  if (!filePath) {
    throw new Error('Usage: node access-summary.js <access.jsonl>');
  }

  console.log(JSON.stringify(await summarizeAccessLog(filePath), null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
