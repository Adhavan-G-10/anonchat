/**
 * Socket.IO Stress Test
 * Simulates multiple concurrent users joining, chatting, and disconnecting
 *
 * Usage:
 *   node backend/src/tests/stress.test.js [numUsers] [serverUrl]
 *
 * Example:
 *   node backend/src/tests/stress.test.js 100 http://localhost:5000
 */

const { io } = require('socket.io-client');

const NUM_USERS = parseInt(process.argv[2]) || 50;
const SERVER_URL = process.argv[3] || 'http://localhost:5000';
const CHAT_DURATION_MS = 5000;

const stats = {
  connected: 0,
  matched: 0,
  messagesSent: 0,
  messagesReceived: 0,
  errors: 0,
  disconnected: 0,
};

console.log(`\n🚀 AnonChat Stress Test`);
console.log(`📡 Server: ${SERVER_URL}`);
console.log(`👥 Users: ${NUM_USERS}`);
console.log(`⏱  Duration: ${CHAT_DURATION_MS}ms per session\n`);

const sockets = [];

function createUser(index) {
  const socket = io(SERVER_URL, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 10000,
  });

  const interests = index % 3 === 0 ? ['gaming'] : index % 3 === 1 ? ['music'] : [];

  socket.on('connect', () => {
    stats.connected++;
    socket.emit('join_queue', { interests });
  });

  socket.on('match_found', () => {
    stats.matched++;

    // Send random messages during session
    const msgInterval = setInterval(() => {
      socket.emit('send_message', { text: `Hello from user ${index} [${Date.now()}]` });
      stats.messagesSent++;
    }, 800);

    // Leave after duration
    setTimeout(() => {
      clearInterval(msgInterval);
      socket.emit('next_user', { interests });
    }, CHAT_DURATION_MS);
  });

  socket.on('receive_message', () => {
    stats.messagesReceived++;
  });

  socket.on('error', () => {
    stats.errors++;
  });

  socket.on('disconnect', () => {
    stats.disconnected++;
  });

  socket.on('connect_error', (err) => {
    stats.errors++;
    console.error(`User ${index} connect error:`, err.message);
  });

  sockets.push(socket);
}

describe('AnonChat Stress Test', () => {
  test('should handle concurrent users', (done) => {
    // Stagger user creation to avoid thundering herd
    let created = 0;
    const createInterval = setInterval(() => {
      createUser(created++);
      if (created >= NUM_USERS) clearInterval(createInterval);
    }, 50);

    // Print stats every 2 seconds
    const statsInterval = setInterval(() => {
      console.log('\n📊 Stats:');
      console.log(`  Connected:   ${stats.connected}/${NUM_USERS}`);
      console.log(`  Matched:     ${stats.matched}`);
      console.log(`  Messages:    sent=${stats.messagesSent} received=${stats.messagesReceived}`);
      console.log(`  Errors:      ${stats.errors}`);
      console.log(`  Disconnected:${stats.disconnected}`);
    }, 2000);

    // Cleanup after test
    setTimeout(() => {
      clearInterval(statsInterval);
      console.log('\n✅ Stress test complete. Disconnecting all...');
      sockets.forEach(s => s.disconnect());
      setTimeout(() => {
        console.log('\n📈 Final Stats:', stats);
        expect(stats.connected).toBeGreaterThan(0);
        done();
      }, 1000);
    }, (CHAT_DURATION_MS * 3) + (NUM_USERS * 50) + 5000);
  }, 60000); // Increase Jest timeout to 60 seconds
});
