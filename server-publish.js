/**
 * Server-Side API Example - Publishing Messages via HTTP
 * 
 * Use this on your backend server to publish messages to connected clients
 * No WebSocket needed - just simple HTTP POST requests
 * 
 * Usage:
 *   node server-publish.js
 */

const http = require('http');

// Configuration
const SERVER_HOST = 'localhost';
const SERVER_PORT = 3008;

/**
 * Publish a message to a client
 * @param {string} message - Message content
 * @param {number} to - Recipient user ID
 * @param {string} type - Recipient type (driver, client, warehouse)
 * @returns {Promise<Object>} Response from server
 */
async function publishMessage(message, to, type) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      message,
      to,
      type
    });

    const options = {
      hostname: SERVER_HOST,
      port: SERVER_PORT,
      path: '/publish',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };

    console.log(`\n📤 Publishing message:`);
    console.log(`   To: ${to}`);
    console.log(`   Type: ${type}`);
    console.log(`   Message: "${message}"`);

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          
          if (res.statusCode === 200 && response.success) {
            console.log(`\n✓ Message published successfully`);
            console.log(`  Message ID: ${response.data.messageId}`);
            console.log(`  Delivered via: ${response.data.deliveredVia.join(', ')}\n`);
            resolve(response);
          } else {
            console.log(`\n✗ Published but not delivered: ${response.message}`);
            resolve(response);
          }
        } catch (error) {
          console.error('Error parsing response:', error.message);
          reject(error);
        }
      });
    });

    req.on('error', (error) => {
      console.error(`\n✗ Request failed: ${error.message}`);
      reject(error);
    });

    req.write(payload);
    req.end();
  });
}

/**
 * Get server status
 * @returns {Promise<Object>} Server status
 */
async function getStatus() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: SERVER_HOST,
      port: SERVER_PORT,
      path: '/status',
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response);
        } catch (error) {
          reject(error);
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

// Example usage
async function runExample() {
  console.log('========================');
  console.log('PubSub Server - Publish Examples');
  console.log('========================');

  try {
    // Check server status
    console.log('\n📊 Checking server status...');
    const status = await getStatus();
    console.log(`   Connected clients: ${status.totalConnected}`);
    console.log(`   RabbitMQ: ${status.rabbitmq}`);

    // Example 1: Publish to a driver
    await publishMessage('delivery_route_updated', 1, 'driver');

    // Example 2: Publish to a warehouse
    await publishMessage('inventory_updated', 5, 'warehouse');

    // Example 3: Publish to a client
    await publishMessage('order_confirmed', 2, 'client');

    // Example 4: Publish to multiple clients (simulate)
    const clientsToNotify = [1, 2, 3];
    for (const clientId of clientsToNotify) {
      await publishMessage(`notification_${clientId}`, clientId, 'driver');
      // Add delay to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.log('\n✓ All examples completed');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run examples
runExample();
