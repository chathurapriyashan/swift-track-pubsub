/**
 * WebSocket Client Example for PubSub Server
 * 
 * This example shows how to connect to the PubSub server
 * using Socket.IO and handle real-time messages.
 * 
 * IMPORTANT: Connect to root URL (http://localhost:3008)
 * NOT to /register path. Registration happens via WebSocket event.
 */

const io = require('socket.io-client');

// Configuration
// Connect to the ROOT URL, NOT /register
const SERVER_URL = 'http://localhost:3008';
const CLIENT_DATA = {
  userId: 1,
  type: 'driver'  // Can be 'driver', 'client', or 'warehouse'
};

console.log(`\n🔌 Connecting to WebSocket: ${SERVER_URL}`);
console.log('   (Connecting to root URL, not /register)\n');

// Create socket connection to ROOT path
const socket = io(SERVER_URL, {
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionAttempts: 10
});

// Connection events
socket.on('connect', () => {
  console.log(`✓ WebSocket Connected`);
  console.log(`  Socket ID: ${socket.id}`);
  console.log(`  Connected to: ${SERVER_URL}\n`);
  
  // Now emit register event (NOT a separate connection)
  console.log(`📝 Registering client...`);
  socket.emit('register', CLIENT_DATA);
});

socket.on('connect_error', (error) => {
  console.error(`✗ Connection Error: ${error.message}`);
  console.error(`\nTroubleshooting:`);
  console.error(`  1. Is server running? npm start`);
  console.error(`  2. Check port 3008 is correct`);
  console.error(`  3. Try: curl http://localhost:3008/health`);
});

socket.on('error', (error) => {
  console.error(`✗ Socket Error: ${error}`);
});

// Successful registration
socket.on('registered', (data) => {
  console.log('\n✓ Registration Successful!');
  console.log('  Client ID:', data.data.clientId);
  console.log('  Queue Name:', data.data.queueName);
  console.log('  Socket ID:', data.data.socketId);
  console.log('\n✅ Ready to receive messages\n');
});

// Registration error
socket.on('register_error', (data) => {
  console.error('\n✗ Registration Error:', data.message);
  if (data.error) console.error('  Details:', data.error);
});

// Receive messages
socket.on('message', (messageData) => {
  console.log('\n📨 New Message Received:');
  console.log('  Message ID:', messageData.messageId);
  console.log('  Content:', messageData.message);
  console.log('  From:', messageData.from);
  console.log('  Timestamp:', new Date(messageData.timestamp).toLocaleString());
  console.log('');
});

// Clients list updated (broadcast from server)
socket.on('clients_updated', (data) => {
  console.log(`\n👥 Connected Clients: ${data.totalClients}`);
  data.clients.forEach(client => {
    console.log(`  - ${client.clientId} (${client.type})`);
  });
  console.log('');
});

// Connection errors
socket.on('error', (error) => {
  console.error('\n✗ Connection Error:', error);
});

// Disconnection
socket.on('disconnect', (reason) => {
  console.log(`\n✗ Disconnected from server (Reason: ${reason})`);
});

// Connection failed
socket.on('connect_error', (error) => {
  console.error('\n✗ Connection Error:', error.message);
});

// Log raw events for debugging
socket.onAny((eventName, ...args) => {
  if (!['message', 'registered', 'clients_updated'].includes(eventName)) {
    console.log(`Event: ${eventName}`, args);
  }
});

// Keep the process alive
process.on('SIGINT', () => {
  console.log('\n\nClosing connection...');
  socket.disconnect();
  process.exit(0);
});
