const os = require('node:os');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const bcrypt = require('bcrypt');

if (!isMainThread && parentPort) {
  parentPort.on('message', async ({ id, op, value, hashOrRounds }) => {
    try {
      const result =
        op === 'compare' ? await bcrypt.compare(value, hashOrRounds) : await bcrypt.hash(value, hashOrRounds);
      parentPort.postMessage({ id, result });
    } catch (error) {
      parentPort.postMessage({ id, error: error.message });
    }
  });
}

let workers = [];
let nextId = 1;
let cursor = 0;
const pending = new Map();

function shouldUseDirectBcrypt() {
  return (
    process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID) || process.env.BCRYPT_WORKER_POOL === 'false'
  );
}

function createWorker() {
  const worker = new Worker(__filename);
  worker.unref();
  worker.on('message', ({ id, result, error }) => {
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(result);
  });
  worker.on('error', (err) => {
    workers = workers.filter((w) => w !== worker);
    for (const [id, job] of pending.entries()) {
      if (job.worker === worker) {
        pending.delete(id);
        job.reject(err);
      }
    }
  });
  return worker;
}

function getPoolWorkers() {
  const targetSize = Math.min(Math.max(2, Number(process.env.BCRYPT_POOL_SIZE) || os.cpus().length || 4), 16);
  while (workers.length < targetSize) {
    workers.push(createWorker());
  }
  return workers;
}

function dispatch(op, value, hashOrRounds) {
  if (shouldUseDirectBcrypt()) {
    return op === 'compare' ? bcrypt.compare(value, hashOrRounds) : bcrypt.hash(value, hashOrRounds);
  }
  const activeWorkers = getPoolWorkers();
  const worker = activeWorkers[cursor % activeWorkers.length];
  cursor = (cursor + 1) % activeWorkers.length;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, worker });
    worker.postMessage({ id, op, value, hashOrRounds });
  });
}

// PHP's password_hash() emits $2y$ hashes; native bcrypt only recognises
// $2a$/$2b$. The variants are algorithmically identical, so rewrite the
// prefix before comparing so legacy PHP-hashed passwords still verify.
function normalizeBcryptPrefix(hash) {
  return typeof hash === 'string' && hash.startsWith('$2y$') ? `$2b$${hash.slice(4)}` : hash;
}

// Offloads bcrypt password comparison to a multi-core worker thread pool.
function comparePassword(password, hash) {
  return dispatch('compare', password, normalizeBcryptPrefix(hash));
}

// Offloads bcrypt password hashing to a multi-core worker thread pool.
function hashPassword(password, rounds = 10) {
  return dispatch('hash', password, rounds);
}

async function closeBcryptPool() {
  const toClose = workers;
  workers = [];
  pending.clear();
  await Promise.all(toClose.map((w) => w.terminate().catch(() => {})));
}

module.exports = { comparePassword, hashPassword, closeBcryptPool, normalizeBcryptPrefix };
