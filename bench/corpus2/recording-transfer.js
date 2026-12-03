'use strict';

const { readFile } = require('node:fs/promises');

async function prepareRecording(recording, signal) {
  const body = await readFile(recording.path, { signal });
  return {
    headers: {
      'content-type': recording.mediaType,
      'content-length': String(body.byteLength),
    },
    body,
  };
}

async function transferRecording(destination, recording, { signal } = {}) {
  const upload = await prepareRecording(recording, signal);
  const response = await fetch(destination, {
    method: 'PUT',
    ...upload,
    signal,
  });

  await response.body?.cancel();
  if (!response.ok) {
    throw new Error(`Recording ${recording.id} was rejected (${response.status})`);
  }

  return response.headers.get('etag');
}

module.exports = { transferRecording };
