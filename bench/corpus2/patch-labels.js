const RACK_CODE = /^[A-Z][0-9]{2}$/u;
const SOCKET_CODE = /^[A-Z]{2}[0-9]{3}$/u;

function formatPatchLabels(ports) {
  return ports.map(({ rack, front, rear }) => {
    if (!RACK_CODE.test(rack) || !SOCKET_CODE.test(front) || !SOCKET_CODE.test(rear)) {
      throw new TypeError('Invalid patch panel port');
    }

    return `${rack}/${front}/${rear}`;
  });
}

module.exports = { formatPatchLabels };
