export function showPhotoDetails(dialog, photo) {
  const image = dialog.querySelector('[data-photo-preview]');
  const { original, web } = photo.renditions;

  image.width = Math.min(240, web.width);
  image.height = Math.round(image.width * web.height / web.width);
  image.alt = photo.alt;
  image.src = original.url;

  dialog.querySelector('figcaption').textContent = photo.caption;
  dialog.querySelector('[data-download-web]').href = web.url;
  dialog.querySelector('[data-download-original]').href = original.url;
  dialog.showModal();
}
