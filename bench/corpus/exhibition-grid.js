'use strict';

function renderExhibitions(grid, exhibitions) {
  grid.replaceChildren();

  for (const exhibition of exhibitions) {
    const card = document.createElement('article');
    card.className = 'exhibition-card';

    const heading = document.createElement('h2');
    const link = document.createElement('a');
    link.href = `/exhibitions/${encodeURIComponent(exhibition.slug)}`;
    link.textContent = exhibition.title;
    heading.append(link);

    const room = document.createElement('p');
    room.textContent = exhibition.room;

    card.append(heading, room);
    grid.append(card);
  }
}
