import { once } from 'node:events';
import app from './src/app.js';
import { config, validateConfig } from './src/config/environment.js';
import { connectDB } from './src/config/database.js';

let database;
try {
  validateConfig();
  database = await connectDB();
  await once(app.listen(config.port), 'listening');
  console.log('LIFE OS API listening on port ' + config.port);
} catch (error) {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + config.port + ' is already in use. Use the running LIFE OS backend or stop it before restarting.');
  } else if (database) {
    console.error('LIFE OS could not listen on port ' + config.port + '. Check the port configuration.');
  } else {
    console.error('LIFE OS could not start. Check MONGODB_URI, JWT_SECRET and database connectivity.');
  }
  await database?.disconnect();
  process.exitCode = 1;
}
