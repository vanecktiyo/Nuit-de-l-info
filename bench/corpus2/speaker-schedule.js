function mountSpeakerSchedule(daySelect, display, days) {
  const viewport = window.matchMedia('(max-width: 720px)');

  function showDay() {
    const day = days.get(daySelect.value);
    if (!day) {
      return;
    }

    display.setDay(day);

    const updateDensity = () => {
      display.setSlotLimit(viewport.matches ? 3 : 8);
    };
    updateDensity();
    viewport.addEventListener('change', updateDensity);
  }

  showDay();
  daySelect.addEventListener('change', showDay);
  return () => daySelect.removeEventListener('change', showDay);
}
