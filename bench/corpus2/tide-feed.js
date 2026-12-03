const MAX_BUFFERED_BYTES = 64 * 1024;

function publishTideReading(sessions, station, samples) {
  const message = {
    type: 'tide.series',
    station,
    samples,
  };

  let delivered = 0;
  for (const { socket, stations } of sessions) {
    if (!stations.has(station) || socket.readyState !== socket.OPEN) {
      continue;
    }
    if (socket.bufferedAmount >= MAX_BUFFERED_BYTES) {
      continue;
    }

    sendReading(socket, message);
    delivered += 1;
  }

  return delivered;
}

function sendReading(socket, message) {
  socket.send(JSON.stringify(message));
}

module.exports = { publishTideReading };
