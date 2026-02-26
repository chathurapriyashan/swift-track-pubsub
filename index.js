require('dotenv').config();
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const amqp = require('amqplib');
const url = require('url');

const app = express();
const server = http.createServer(app);

app.use(express.json());

// Configuration
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://localhost';
const SERVER_PORT = process.env.SERVER_PORT || 3008;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Global variables
let connection = null;
let channel = null;
const connectedClients = new Map(); // Map<clientId, { userId, type, ws, queueName, registeredAt }>
const clientQueues = new Map(); // Map<clientId, queueName>
const wsToClient = new Map(); // Map<WebSocket, clientId> for quick lookup

// Initialize RabbitMQ connection
async function initializeRabbitMQ() {
  try {
    connection = await amqp.connect(RABBITMQ_URL);
    channel = await connection.createChannel();
    
    // Set prefetch to 1 for fair dispatch
    await channel.prefetch(1);
    
    // Set up error handlers
    connection.on('error', (err) => {
      console.error('RabbitMQ Connection error:', err);
      setTimeout(initializeRabbitMQ, 5000);
    });
    
    channel.on('error', (err) => {
      console.error('RabbitMQ Channel error:', err);
    });

    console.log('✓ Connected to RabbitMQ');
    return true;
  } catch (error) {
    console.error('Failed to connect to RabbitMQ:', error.message);
    console.log('Retrying in 5 seconds...');
    setTimeout(initializeRabbitMQ, 5000);
    return false;
  }
}

// Create queue for a client
async function createClientQueue(userId, type) {
  if (!channel) return null;

  try {
    const queueName = `client_${type}_${userId}`;
    
    // Declare queue with durable option
    await channel.assertQueue(queueName, {
      durable: true,
      arguments: {
        'x-message-ttl': 3600000 // 1 hour message TTL
      }
    });

    console.log(`✓ Queue created: ${queueName}`);
    return queueName;
  } catch (error) {
    console.error(`Error creating queue for user ${userId}:`, error.message);
    return null;
  }
}

// Start consuming messages from client's queue
async function startConsumeMessages(clientId, userId, type, queueName, ws) {
  if (!channel) return;

  try {
    await channel.consume(queueName, async (msg) => {
      if (msg) {
        const messageContent = JSON.parse(msg.content.toString());
        
        console.log(`📨 Message consumed from ${queueName}:`, messageContent.messageId);
        
        // Send to connected WebSocket if available
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'message',
            data: messageContent
          }));
          console.log(`✉️  Message sent to ${clientId} via WebSocket`);
        } else {
          console.log(`📦 Message queued for offline delivery: ${clientId}`);
        }
        
        // Acknowledge the message
        channel.ack(msg);
      }
    });

    console.log(`✓ Started consuming from queue: ${queueName}`);
  } catch (error) {
    console.error(`Error consuming messages from ${queueName}:`, error.message);
  }
}

// Broadcast connected clients to all clients
function broadcastConnectedClients() {
  const clientsList = Array.from(connectedClients.entries()).map(([id, data]) => ({
    clientId: id,
    userId: data.userId,
    type: data.type,
    registeredAt: data.registeredAt
  }));

  connectedClients.forEach((clientData) => {
    if (clientData.ws && clientData.ws.readyState === WebSocket.OPEN) {
      clientData.ws.send(JSON.stringify({
        type: 'clients_updated',
        data: {
          totalClients: connectedClients.size,
          clients: clientsList
        }
      }));
    }
  });
}

// WebSocket server (handles /register path)
const wss = new WebSocket.Server({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const pathname = url.parse(req.url).pathname;

  if (pathname === '/register') {
    wss.handleUpgrade(req, socket, head, (ws) => {
      handleRegisterConnection(ws, req);
    });
  } else {
    socket.destroy();
  }
});

// Handle WebSocket connection for registration
function handleRegisterConnection(ws, req) {
  console.log(`\n🔌 New WebSocket connection from ${req.socket.remoteAddress}`);

  // Wait for register message
  ws.once('message', async (message) => {
    try {
      const data = JSON.parse(message.toString());

      if (data.type !== 'register') {
        ws.send(JSON.stringify({
          type: 'error',
          message: 'First message must be register'
        }));
        ws.close();
        return;
      }

      const { userId, clientType } = data;

      // Validation
      if (!userId || !clientType) {
        ws.send(JSON.stringify({
          type: 'register_error',
          message: 'userId and clientType are required'
        }));
        ws.close();
        return;
      }

      const validTypes = ['driver', 'client', 'warehouse'];
      if (!validTypes.includes(clientType)) {
        ws.send(JSON.stringify({
          type: 'register_error',
          message: `Invalid type. Must be one of: ${validTypes.join(', ')}`
        }));
        ws.close();
        return;
      }

      const clientId = `${userId}_${clientType}`;

      // Check if already registered
      if (connectedClients.has(clientId)) {
        const oldWs = connectedClients.get(clientId).ws;
        // Close old connection
        if (oldWs && oldWs.readyState === WebSocket.OPEN) {
          oldWs.close(1000, 'New connection from same client');
          console.log(`  Closed old connection: ${clientId}`);
        }
      }

      // Create queue for this client
      const queueName = await createClientQueue(userId, clientType);
      if (!queueName) {
        ws.send(JSON.stringify({
          type: 'register_error',
          message: 'Failed to create queue for client'
        }));
        ws.close();
        return;
      }

      // Store client information
      connectedClients.set(clientId, {
        userId,
        type: clientType,
        queueName,
        ws,
        registeredAt: new Date()
      });

      clientQueues.set(clientId, queueName);
      wsToClient.set(ws, clientId);

      // Start consuming messages for this client
      await startConsumeMessages(clientId, userId, clientType, queueName, ws);

      // Send registration confirmation
      ws.send(JSON.stringify({
        type: 'registered',
        data: {
          success: true,
          clientId,
          userId,
          clientType,
          queueName,
          message: 'Registered successfully'
        }
      }));

      console.log(`✓ Client registered via WebSocket: ${clientId}`);

      // Broadcast updated client list
      broadcastConnectedClients();

      // Set up message handler for future messages
      ws.on('message', (message) => {
        try {
          const data = JSON.parse(message.toString());
          console.log(`📤 Message from ${clientId}:`, data);
          // Handle any future messages from client
        } catch (e) {
          console.error('Invalid message format:', e.message);
        }
      });

      // Handle disconnection
      ws.on('close', (code, reason) => {
        connectedClients.delete(clientId);
        wsToClient.delete(ws);
        console.log(`✗ Client disconnected: ${clientId} (code: ${code}, reason: ${reason})`);
        broadcastConnectedClients();
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error(`WebSocket error for ${clientId}:`, error.message);
      });

    } catch (error) {
      console.error('Error during registration:', error);
      ws.send(JSON.stringify({
        type: 'register_error',
        message: 'Internal server error',
        error: NODE_ENV === 'development' ? error.message : undefined
      }));
      ws.close();
    }
  });

  // Handle messages before registration
  ws.on('message', () => {
    // Already handled in ws.once above
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error.message);
  });

  ws.on('close', () => {
    console.log('✗ WebSocket closed (before registration)');
  });
}

// GET / - Show API information
app.get('/', (req, res) => {
  const status = {
    server: 'running',
    rabbitmq: connection ? 'connected' : 'disconnected',
    connectedClients: Array.from(connectedClients.entries()).map(([clientId, data]) => ({
      clientId,
      userId: data.userId,
      type: data.type,
      registeredAt: data.registeredAt,
      isConnected: data.ws && data.ws.readyState === WebSocket.OPEN
    })),
    totalConnected: connectedClients.size
  };

  res.status(200).json({
    service: 'PubSub Server with Native WebSocket',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    pubsub_status: status,
    websocket: {
      url: `ws://localhost:${SERVER_PORT}/register`,
      protocol: 'WebSocket (native)',
      note: 'Connect to /register path with WebSocket',
      example: 'new WebSocket("ws://localhost:3008/register")'
    },
    http_endpoints: {
      root: 'GET / (this endpoint - returns status + info)',
      publish: 'POST /publish',
      status: 'GET /status (detailed status)',
      health: 'GET /health (health check)'
    },
    websocket_messages: {
      client_to_server: {
        register: '{ type: "register", userId: 1, clientType: "driver" }'
      },
      server_to_client: {
        registered: 'Registration confirmation',
        message: 'New message from server',
        clients_updated: 'List of connected clients',
        register_error: 'Registration error'
      }
    }
  });
});

// GET /register - Show helpful error (not a WebSocket upgrade)
app.get('/register', (req, res) => {
  res.status(400).json({
    error: 'Invalid request',
    message: '/register is a WebSocket endpoint, not HTTP',
    correct_usage: {
      step1: 'Create WebSocket: const ws = new WebSocket("ws://localhost:3008/register")',
      step2: 'Send register message: ws.send(JSON.stringify({type: "register", userId: 1, clientType: "driver"}))',
      step3: 'Listen for messages: ws.onmessage = (event) => {...}',
      example: 'See browser-client.html for full working example'
    }
  });
});

// POST /publish - Publish message to client queue
app.post('/publish', async (req, res) => {
  try {
    const { message, to, type } = req.body;

    // Validation
    if (!message || !to || !type) {
      return res.status(400).json({
        success: false,
        message: 'message, to (userId), and type are required'
      });
    }

    const clientId = `${to}_${type}`;

    // Build message payload
    const messagePayload = {
      message,
      from: 'server',
      to,
      type,
      timestamp: new Date(),
      messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };

    // Check if client is registered
    const clientData = connectedClients.get(clientId);
    let deliveredVia = [];

    // Deliver via WebSocket if connected
    if (clientData && clientData.ws && clientData.ws.readyState === WebSocket.OPEN) {
      clientData.ws.send(JSON.stringify({
        type: 'message',
        data: messagePayload
      }));
      deliveredVia.push('websocket');
      console.log(`✉️  Message delivered via WebSocket to ${clientId}: ${messagePayload.messageId}`);
    }

    // Always publish to RabbitMQ for persistence and offline delivery
    const queueName = clientQueues.get(clientId) || `client_${type}_${to}`;
    
    try {
      // Ensure queue exists
      if (!clientQueues.has(clientId)) {
        await createClientQueue(to, type);
      }

      const published = channel.sendToQueue(
        queueName,
        Buffer.from(JSON.stringify(messagePayload)),
        { persistent: true }
      );

      if (published) {
        deliveredVia.push('rabbitmq');
        console.log(`📤 Message published to RabbitMQ queue ${queueName}: ${messagePayload.messageId}`);
      }
    } catch (error) {
      console.error(`Error publishing to RabbitMQ: ${error.message}`);
    }

    if (deliveredVia.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Client ${clientId} is not registered and cannot be queued`,
        deliveredVia
      });
    }

    res.status(200).json({
      success: true,
      message: 'Message published successfully',
      data: {
        clientId,
        to,
        type,
        messageId: messagePayload.messageId,
        deliveredVia
      }
    });
  } catch (error) {
    console.error('Error during publish:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /status - Check server and connected clients
app.get('/status', (req, res) => {
  const status = {
    server: 'running',
    rabbitmq: connection ? 'connected' : 'disconnected',
    connectedClients: Array.from(connectedClients.entries()).map(([clientId, data]) => ({
      clientId,
      userId: data.userId,
      type: data.type,
      registeredAt: data.registeredAt,
      isConnected: data.ws && data.ws.readyState === WebSocket.OPEN
    })),
    totalConnected: connectedClients.size
  };

  res.status(200).json(status);
});

// GET /health - Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Graceful shutdown
async function gracefulShutdown() {
  console.log('\nShutting down gracefully...');
  
  try {
    // Close all WebSocket connections
    wss.clients.forEach((ws) => {
      ws.close(1001, 'Server shutting down');
    });
    console.log('✓ Closed all WebSocket connections');

    // Close HTTP server
    server.close(() => {
      console.log('✓ HTTP Server closed');
    });

    // Close RabbitMQ channel and connection
    if (channel) {
      await channel.close();
      console.log('✓ RabbitMQ Channel closed');
    }
    if (connection) {
      await connection.close();
      console.log('✓ RabbitMQ Connection closed');
    }
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

// Start server
async function startServer() {
  try {
    // Initialize RabbitMQ connection
    const connected = await initializeRabbitMQ();
    
    if (!connected) {
      console.log('Waiting for RabbitMQ connection...');
      return setTimeout(startServer, 5000);
    }

    // Start HTTP and WebSocket server
    server.listen(SERVER_PORT, '0.0.0.0',() => {
      console.log(`\n🚀 PubSub Server running on port ${SERVER_PORT}`);
      console.log(`� WebSocket: ws://localhost:${SERVER_PORT}/register`);
      console.log(`📦 RabbitMQ: ${RABBITMQ_URL}`);
      console.log(`🔧 Environment: ${NODE_ENV}\n`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
