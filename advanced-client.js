/**
 * Advanced WebSocket Client Example
 * 
 * Demonstrates:
 * - Auto-reconnection
 * - Message buffering during offline
 * - Event acknowledgment
 * - Error handling
 * - Heartbeat/keep-alive
 */

const io = require('socket.io-client');

class PubSubClient {
  constructor(serverUrl = 'http://localhost:3008', userId, type) {
    this.serverUrl = serverUrl;
    this.userId = userId;
    this.type = type;
    this.socket = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.messageQueue = [];
    this.isRegistered = false;
  }

  connect() {
    console.log(`\n🔌 Connecting to WebSocket...`);
    console.log(`   URL: ${this.serverUrl} (root path, not /register)`);
    console.log(`   Client: ${this.userId} (${this.type})\n`);
    
    this.socket = io(this.serverUrl, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: this.maxReconnectAttempts,
      transports: ['websocket', 'polling']
    });

    this.setupEventHandlers();
  }

  setupEventHandlers() {
    // Connection events
    this.socket.on('connect', () => {
      this.reconnectAttempts = 0;
      console.log(`✓ Connected (Socket ID: ${this.socket.id})`);
      this.register();
    });

    this.socket.on('registered', (data) => {
      this.isRegistered = true;
      console.log(`\n✓ Registration Successful!`);
      console.log(`  Client ID: ${data.data.clientId}`);
      console.log(`  Queue: ${data.data.queueName}`);
      console.log(`  Status: Ready to receive messages\n`);
      
      // Flush queued messages
      this.flushMessageQueue();
    });

    this.socket.on('register_error', (data) => {
      console.error(`✗ Registration Error: ${data.message}`);
      if (data.error) console.error(`  ${data.error}`);
    });

    this.socket.on('message', (messageData) => {
      this.handleMessage(messageData);
    });

    this.socket.on('clients_updated', (data) => {
      console.log(`\n👥 Connected Clients (${data.totalClients}):`);
      data.clients.forEach(client => {
        const status = client.clientId === `${this.userId}_${this.type}` ? '📍' : '  ';
        console.log(`  ${status} ${client.clientId} (${client.type})`);
      });
      console.log('');
    });

    // Error events
    this.socket.on('error', (error) => {
      console.error(`⚠️  Error: ${error}`);
    });

    this.socket.on('connect_error', (error) => {
      this.reconnectAttempts++;
      console.error(`⚠️  Connection Error (Attempt ${this.reconnectAttempts}): ${error.message}`);
    });

    // Disconnection
    this.socket.on('disconnect', (reason) => {
      this.isRegistered = false;
      console.log(`\n✗ Disconnected (Reason: ${reason})`);
      
      if (reason === 'io server disconnect') {
        // Server explicitly disconnected, attempt to reconnect
        console.log('Attempting to reconnect...');
      }
    });

    this.socket.on('reconnect', () => {
      console.log('✓ Reconnected');
    });

    this.socket.on('reconnect_attempt', () => {
      console.log('Reconnecting...');
    });

    this.socket.on('reconnect_error', (error) => {
      console.error(`Reconnection error: ${error.message}`);
    });

    this.socket.on('reconnect_failed', () => {
      console.error('Failed to reconnect after max attempts');
    });
  }

  register() {
    if (!this.socket.connected) {
      console.log('⚠️  Socket not connected, cannot register');
      return;
    }

    console.log(`\n📝 Registering as ${this.type} #${this.userId}...`);
    this.socket.emit('register', {
      userId: this.userId,
      type: this.type
    });
  }

  handleMessage(messageData) {
    if (!this.isRegistered) {
      this.messageQueue.push(messageData);
      console.log('📦 Message queued (not yet registered)');
      return;
    }

    console.log('\n📨 Message Received:');
    console.log(`  ID: ${messageData.messageId}`);
    console.log(`  Content: ${messageData.message}`);
    console.log(`  From: ${messageData.from}`);
    console.log(`  Type: ${messageData.type}`);
    console.log(`  Time: ${new Date(messageData.timestamp).toLocaleString()}\n`);

    this.onMessageReceived(messageData);
  }

  flushMessageQueue() {
    if (this.messageQueue.length === 0) return;

    console.log(`\n📦 Processing ${this.messageQueue.length} queued message(s)...\n`);
    const messages = [...this.messageQueue];
    this.messageQueue = [];

    messages.forEach(msg => this.handleMessage(msg));
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      console.log('✓ Disconnected');
    }
  }

  isConnected() {
    return this.socket && this.socket.connected;
  }

  // Override these methods in subclass for custom behavior
  onMessageReceived(message) {
    // Handle message here
  }

  onRegistered() {
    // Called when client is registered
  }

  onDisconnected() {
    // Called when client disconnects
  }
}

// Example usage
if (require.main === module) {
  const client = new PubSubClient('http://localhost:3008', 1, 'driver');
  
  client.onMessageReceived = (message) => {
    // Custom message handling
    console.log(`Custom handler: ${message.message}`);
  };

  client.connect();

  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n\nShutting down...');
    client.disconnect();
    process.exit(0);
  });
}

module.exports = PubSubClient;
