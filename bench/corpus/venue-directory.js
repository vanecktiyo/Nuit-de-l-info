'use strict';

async function renderVenueDirectory(root, revision) {
  const url = `/assets/venues/${encodeURIComponent(revision)}.json`;
  await renderVenueCount(root.querySelector('[data-venue-count]'), url);
  await renderVenueList(root.querySelector('[data-venue-list]'), url);
}

async function renderVenueCount(element, url) {
  const venues = await readVenues(url);
  element.textContent = venues.length;
}

async function renderVenueList(list, url) {
  const venues = await readVenues(url);
  const rows = document.createDocumentFragment();

  for (const venue of venues) {
    const row = document.createElement('li');
    row.textContent = `${venue.name} — ${venue.district}`;
    rows.append(row);
  }

  list.replaceChildren(rows);
}

async function readVenues(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Venue directory request failed (${response.status})`);
  }
  return response.json();
}
