/**
 * Native WebSocket Client Example for Node.js
 * 
 * Connects to PubSub Server using native WebSocket (ws library)
 * 
 * Usage:
 *   npm install ws
 *   node node-client.js
 */

const WebSocket = require('ws');

// Configuration
const SERVER_URL = 'ws://localhost:3008/register';
const USER_ID = 1;
const CLIENT_TYPE = 'driver';  // 'driver', 'client', or 'warehouse'

class WebSocketClient {
  constructor(url, userId, clientType) {
    this.url = url;
    this.userId = userId;
    this.clientType = clientType;
    this.clientId = `${userId}_${clientType}`;
    this.ws = null;
    this.isConnected = false;
    this.isRegistered = false;
  }

  connect() {
    console.log(`\n🔌 Connecting to ${this.url}`);
    console.log(`   Client: ${this.clientId}\n`);

    this.ws = new WebSocket(this.url);

    // Connection opened
    this.ws.on('open', () => {
      this.isConnected = true;
      console.log('✓ WebSocket connected');

      // Send registration message
      console.log(`📝 Registering as ${this.clientType} #${this.userId}...\n`);
      this.ws.send(JSON.stringify({
        type: 'register',
        userId: this.userId,
        clientType: this.clientType
      }));
    });

    // Handle incoming messages
    this.ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleMessage(message);
      } catch (error) {
        console.error('Error parsing message:', error.message);
      }
    });

    // Connection errors
    this.ws.on('error', (error) => {
      console.error(`✗ WebSocket error: ${error.message}`);
    });

    // Connection closed
    this.ws.on('close', (code, reason) => {
      this.isConnected = false;
      this.isRegistered = false;
      console.log(`\n✗ WebSocket closed (code: ${code}, reason: ${reason})`);
    });
  }

  handleMessage(message) {
    const { type, data } = message;

    if (type === 'registered') {
      this.isRegistered = true;
      console.log(`✓ Registration Successful!`);
      console.log(`  Client ID: ${data.clientId}`);
      console.log(`  Queue: ${data.queueName}`);
      console.log(`  Status: Ready to receive messages\n`);
    } 
    else if (type === 'register_error') {
      console.error(`✗ Registration Error: ${message.message}`);
      if (message.error) console.error(`  ${message.error}`);
      this.disconnect();
    } 
    else if (type === 'message') {
      this.handleIncomingMessage(data);
    } 
    else if (type === 'clients_updated') {
      this.handleClientsUpdated(message.data);
    }
    else if (type === 'error') {
      console.error(`✗ Error: ${message.message}`);
    }
    else {
      console.log(`📬 Message type: ${type}`, data);
    }
  }

  handleIncomingMessage(messageData) {
    console.log('\n📨 Message Received:');
    console.log(`  Content: ${messageData.message}`);
    console.log(`  Message ID: ${messageData.messageId}`);
    console.log(`  From: ${messageData.from}`);
    console.log(`  Type: ${messageData.type}`);
    console.log(`  Time: ${new Date(messageData.timestamp).toLocaleString()}\n`);
  }

  handleClientsUpdated(data) {
    console.log(`\n👥 Connected Clients (${data.totalClients}):`);
    data.clients.forEach(client => {
      const indicator = client.clientId === this.clientId ? '📍' : '  ';
      console.log(`  ${indicator} ${client.clientId} (${client.type})`);
    });
    console.log('');
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.isConnected = false;
      this.isRegistered = false;
      console.log('✓ Disconnected');
    }
  }

  isReady() {
    return this.isConnected && this.isRegistered;
  }
}

// Main
const client = new WebSocketClient(SERVER_URL, USER_ID, CLIENT_TYPE);
client.connect();

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\nShutting down...');
  client.disconnect();
  process.exit(0);
});

// Keep the process alive
setInterval(() => {
  if (client.isReady()) {
    // Client is connected and registered, ready to receive messages
  }
}, 1000);
