const { setImmediate } = require('node:timers/promises');

class ExportJobs {
  #jobs = new Map();

  start(id, generate) {
    if (this.#jobs.has(id)) {
      throw new Error(`Export ${id} already exists`);
    }

    const job = { state: 'running' };
    this.#jobs.set(id, job);

    Promise.resolve().then(generate).then(
      file => {
        job.file = file;
        job.state = 'ready';
      },
      error => {
        job.error = error;
        job.state = 'failed';
      },
    );
  }

  status(id) {
    return this.#jobs.get(id)?.state;
  }

  async result(id) {
    const job = this.#jobs.get(id);
    if (!job) {
      throw new Error(`Unknown export ${id}`);
    }

    while (job.state === 'running') {
      await setImmediate();
    }

    if (job.state === 'failed') {
      throw job.error;
    }

    return job.file;
  }

  remove(id) {
    return this.#jobs.delete(id);
  }
}

module.exports = { ExportJobs };
