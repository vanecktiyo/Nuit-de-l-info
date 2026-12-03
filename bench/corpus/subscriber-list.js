function quoteField(value) {
  const field = String(value ?? '');
  return `"${field.replaceAll('"', '""')}"`;
}

function exportSubscribers(subscribers, maxBytes = 10 * 1024 * 1024) {
  let csv = 'email,name,language\r\n';

  for (const subscriber of subscribers) {
    const email = subscriber.email.trim();
    const address = new RegExp('^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', 'u');

    if (!address.test(email)) {
      continue;
    }

    const name = quoteField(subscriber.name);
    const language = quoteField(subscriber.language);
    csv += `${quoteField(email)},${name},${language}\r\n`;

    if (Buffer.byteLength(csv, 'utf8') > maxBytes) {
      throw new RangeError('The subscriber list exceeds the upload limit');
    }
  }

  return csv;
}

module.exports = { exportSubscribers };
