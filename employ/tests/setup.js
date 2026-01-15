const { MongoMemoryServer } = require('mongodb-memory-server');

// Start an in-memory MongoDB instance and set MONGO_URI before tests
(async () => {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGO_URI = uri;
  // ensure we run server in test mode
  process.env.NODE_ENV = 'test';
  // store for cleanup
  global.__MONGOD__ = mongod;
})();

// Ensure we stop the mongod instance on process exit
process.on('exit', async () => {
  if (global.__MONGOD__) await global.__MONGOD__.stop();
});