async function createPreview(releaseFile, productCodes) {
  const { readFile } = await import('node:fs/promises');
  const entries = [];

  for (const code of productCodes) {
    const release = JSON.parse(await readFile(releaseFile, 'utf8'));
    if (!Object.hasOwn(release.products, code)) {
      continue;
    }

    const product = release.products[code];
    entries.push({
      code,
      name: product.name,
      price: product.price,
      currency: release.currency,
    });
  }

  return entries;
}

async function main() {
  const [, , releaseFile, ...productCodes] = process.argv;
  if (!releaseFile) {
    throw new Error('Usage: node catalog-preview.js <release.json> [code ...]');
  }

  const preview = await createPreview(releaseFile, productCodes);
  console.log(JSON.stringify(preview, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
