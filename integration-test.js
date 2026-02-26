/**
 * Integration Test Example
 * 
 * This script demonstrates a complete workflow:
 * 1. Start multiple WebSocket clients
 * 2. Register them with different types
 * 3. Publish messages to them
 * 4. Verify messages are received
 */

const io = require('socket.io-client');
const http = require('http');

const SERVER_URL = 'http://localhost:3008';

// Helper function for HTTP requests
function httpPost(endpoint, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const options = {
      hostname: 'localhost',
      port: 3008,
      path: endpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve(body);
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Client class
class TestClient {
  constructor(userId, type) {
    this.userId = userId;
    this.type = type;
    this.clientId = `${userId}_${type}`;
    this.receivedMessages = [];
    this.socket = null;
    this.isReady = false;
  }

  async connect() {
    return new Promise((resolve) => {
      this.socket = io(SERVER_URL);

      this.socket.on('connect', () => {
        console.log(`  ✓ ${this.clientId} connected`);
        this.socket.emit('register', {
          userId: this.userId,
          type: this.type
        });
      });

      this.socket.on('registered', (data) => {
        this.isReady = true;
        console.log(`  ✓ ${this.clientId} registered`);
        resolve(true);
      });

      this.socket.on('message', (msg) => {
        this.receivedMessages.push(msg);
        console.log(`  📨 ${this.clientId} received: ${msg.message}`);
      });

      this.socket.on('register_error', (error) => {
        console.error(`  ✗ ${this.clientId} registration failed:`, error.message);
        resolve(false);
      });
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      console.log(`  ✓ ${this.clientId} disconnected`);
    }
  }
}

// Main test function
async function runIntegrationTest() {
  console.log('\n╔════════════════════════════════════════════════╗');
  console.log('║     PubSub Server - Integration Test           ║');
  console.log('╚════════════════════════════════════════════════╝\n');

  const clients = [];

  try {
    // Step 1: Create and connect clients
    console.log('📍 Step 1: Creating and connecting clients...\n');
    
    const driver1 = new TestClient(1, 'driver');
    const driver2 = new TestClient(2, 'driver');
    const warehouse = new TestClient(5, 'warehouse');
    const client = new TestClient(10, 'client');

    clients.push(driver1, driver2, warehouse, client);

    // Connect all clients
    await Promise.all([
      driver1.connect(),
      driver2.connect(),
      warehouse.connect(),
      client.connect()
    ]);

    // Wait for all registrations to complete
    await new Promise(resolve => setTimeout(resolve, 1000));

    console.log('\n✓ All clients connected and registered\n');

    // Step 2: Publish messages
    console.log('📍 Step 2: Publishing messages...\n');

    const messages = [
      { message: 'delivery_route_updated', to: 1, type: 'driver' },
      { message: 'delivery_route_updated', to: 2, type: 'driver' },
      { message: 'inventory_updated', to: 5, type: 'warehouse' },
      { message: 'order_confirmed', to: 10, type: 'client' }
    ];

    for (const msg of messages) {
      const response = await httpPost('/publish', msg);
      if (response.success) {
        console.log(`  ✓ Published to ${msg.to}_${msg.type}: "${msg.message}"`);
        console.log(`    Delivered via: ${response.data.deliveredVia.join(', ')}`);
      } else {
        console.log(`  ✗ Failed to publish to ${msg.to}_${msg.type}`);
      }
    }

    // Step 3: Wait for message delivery
    console.log('\n📍 Step 3: Waiting for message delivery...\n');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Step 4: Verify results
    console.log('\n📍 Step 4: Verifying message delivery...\n');

    let allPassed = true;
    for (const client of clients) {
      const expected = 1; // Each client should receive 1 message
      const received = client.receivedMessages.length;
      const status = received === expected ? '✓' : '✗';

      console.log(`  ${status} ${client.clientId}`);
      console.log(`    Expected: ${expected} message, Received: ${received}`);

      if (received !== expected) {
        allPassed = false;
      }

      if (received > 0) {
        client.receivedMessages.forEach((msg, idx) => {
          console.log(`    Message ${idx + 1}: "${msg.message}"`);
        });
      }
    }

    // Step 5: Test offline message queuing
    console.log('\n📍 Step 5: Testing offline message queuing...\n');

    // Disconnect driver2
    driver2.disconnect();
    console.log('  ✓ Driver #2 disconnected (simulating offline)\n');

    // Publish message while offline
    const offlineMsg = { message: 'urgent_delivery', to: 2, type: 'driver' };
    const response = await httpPost('/publish', offlineMsg);
    console.log(`  ✓ Published message to offline client:`);
    console.log(`    Delivered via: ${response.data.deliveredVia.join(', ')}\n`);

    // Reconnect driver2
    console.log('  Reconnecting driver #2...');
    await driver2.connect();
    await new Promise(resolve => setTimeout(resolve, 1500));

    if (driver2.receivedMessages.length > 1) {
      console.log(`  ✓ Driver #2 received offline message after reconnection`);
    } else {
      console.log(`  ⚠️  Driver #2 message delivery incomplete`);
      allPassed = false;
    }

    // Results summary
    console.log('\n╔════════════════════════════════════════════════╗');
    console.log('║              Test Results                      ║');
    console.log('╚════════════════════════════════════════════════╝\n');

    if (allPassed) {
      console.log('✅ All tests passed!\n');
    } else {
      console.log('⚠️  Some tests failed. Check the details above.\n');
    }

    // Print summary statistics
    console.log('📊 Summary Statistics:');
    console.log(`  Total clients: ${clients.length}`);
    console.log(`  Total messages sent: ${messages.length}`);
    console.log(`  Total messages received: ${clients.reduce((sum, c) => sum + c.receivedMessages.length, 0)}\n`);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  } finally {
    // Cleanup
    console.log('📍 Cleanup: Disconnecting all clients...\n');
    for (const client of clients) {
      client.disconnect();
    }
    console.log('\n✓ Test complete\n');
    process.exit(0);
  }
}

// Run test
runIntegrationTest().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
