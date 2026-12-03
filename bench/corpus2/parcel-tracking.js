'use strict';

const MAX_TRACKING_NUMBERS = 100;

async function requestTracking(carrierOrigin, trackingNumbers, signal) {
  if (trackingNumbers.length > MAX_TRACKING_NUMBERS) {
    throw new RangeError(`A tracking request accepts up to ${MAX_TRACKING_NUMBERS} numbers`);
  }

  const response = await fetch(new URL('/v2/tracking/status', carrierOrigin), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ trackingNumbers }),
    signal,
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Tracking service returned ${response.status}`);
  }

  const { shipments } = await response.json();
  return new Map(shipments.map((entry) => [entry.trackingNumber, entry]));
}

async function readParcelStatus(carrierOrigin, trackingNumber, signal) {
  const shipments = await requestTracking(carrierOrigin, [trackingNumber], signal);
  return shipments.get(trackingNumber)?.state ?? 'pending';
}

async function loadManifestTracking(manifestStore, carrierOrigin, manifestId, { signal } = {}) {
  const manifest = await manifestStore.get(manifestId);
  const entries = [];

  for (const { reference, trackingNumber } of manifest.parcels) {
    const state = await readParcelStatus(carrierOrigin, trackingNumber, signal);
    entries.push({ reference, trackingNumber, state });
  }

  return { id: manifestId, dispatchedAt: manifest.dispatchedAt, entries };
}

module.exports = { loadManifestTracking };
