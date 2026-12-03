export function mountAuctionClock(output, closesAtMs) {
  function render() {
    const seconds = Math.max(0, Math.ceil((closesAtMs - Date.now()) / 1000));
    const label = seconds === 0 ? 'Closed' : `${seconds}s`;
    if (output.textContent !== label) {
      output.textContent = label;
    }
    return seconds > 0;
  }

  if (!render()) {
    return () => {};
  }

  const timer = setInterval(() => {
    if (!render()) {
      clearInterval(timer);
    }
  }, 1000);

  return () => clearInterval(timer);
}
