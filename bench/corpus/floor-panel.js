'use strict';

function mountFloorPanel(container, floor) {
  const panel = document.createElement('aside');
  panel.className = 'floor-panel';

  const heading = document.createElement('h2');
  heading.textContent = floor.name;

  const description = document.createElement('p');
  description.textContent = floor.description;

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = 'Close';
  closeButton.addEventListener('click', close);

  function close() {
    panel.remove();
  }

  function handleKey(event) {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      close();
    }
  }

  window.addEventListener('keydown', handleKey);
  panel.append(heading, description, closeButton);
  container.append(panel);

  return close;
}
