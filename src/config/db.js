const mongoose = require('mongoose');
const { env } = require('./env');

let cachedPromise = null;
let listenersBound = false;

function bindConnectionListeners() {
  if (listenersBound) return;
  listenersBound = true;
  mongoose.connection.on('disconnected', () => {
    cachedPromise = null;
  });
  mongoose.connection.on('error', () => {
    cachedPromise = null;
  });
}

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  bindConnectionListeners();
  if (!cachedPromise) {
    mongoose.set('strictQuery', true);
    cachedPromise = mongoose
      .connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000
      })
      .finally(() => {
        cachedPromise = null;
      });
  }
  await cachedPromise;
  return mongoose.connection;
}

module.exports = { connectDB };
