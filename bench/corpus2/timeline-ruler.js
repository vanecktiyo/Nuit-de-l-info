export function updateTimelineRuler(ruler) {
  const markers = ruler.querySelectorAll('[data-timeline-marker]');
  const labels = ruler.querySelectorAll('[data-timeline-label]');
  let nextLeft = ruler.getBoundingClientRect().right;

  for (let index = markers.length - 1; index >= 0; index -= 1) {
    const left = markers[index].getBoundingClientRect().left;
    const labelWidth = Math.max(0, Math.floor(nextLeft - left - 8));
    labels[index].style.maxWidth = `${labelWidth}px`;
    nextLeft = left;
  }
}
