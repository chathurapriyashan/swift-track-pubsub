# WebSocket Connection Troubleshooting Guide

## The Problem: "Could not connect to http://localhost:3008/register"

You're trying to connect to `/register` as a WebSocket endpoint, but it doesn't exist.

### ❌ WRONG - This will fail:

```javascript
const socket = io('http://localhost:3008/register');
```

**Error:**
```
Error: socket hang up
Request URL: http://localhost:3008/register
```

---

## ✅ CORRECT - Connect to root URL first:

```javascript
const socket = io('http://localhost:3008');  // Connect to ROOT, not /register
```

Then emit the register event:

```javascript
socket.on('connect', () => {
  socket.emit('register', {
    userId: 1,
    type: 'driver'
  });
});
```

---

## WebSocket Connection Flow

```
1. Connect to root URL
   ↓
   io('http://localhost:3008')
   ↓
2. Server accepts WebSocket connection
   ↓
   socket.on('connect', ...)
   ↓
3. Emit register event
   ↓
   socket.emit('register', {userId, type})
   ↓
4. Wait for registered event
   ↓
   socket.on('registered', ...)
   ↓
5. Listen for messages
   ↓
   socket.on('message', ...)
```

---

## Quick Reference

| What | Server Endpoint | Client Code |
|------|---|---|
| **WebSocket URL** | Root `/` | `io('http://localhost:3008')` |
| **Register** | WebSocket event | `socket.emit('register', {...})` |
| **HTTP Publish** | `POST /publish` | `curl -X POST http://localhost:3008/publish` |
| **Check Status** | `GET /status` | `curl http://localhost:3008/status` |

---

## Node.js Client Example

```javascript
const io = require('socket.io-client');

// Step 1: Connect to WebSocket (root URL)
const socket = io('http://localhost:3008');

// Step 2: Handle connection
socket.on('connect', () => {
  console.log('✓ Connected');
  
  // Step 3: Register via event (not HTTP endpoint)
  socket.emit('register', {
    userId: 1,
    type: 'driver'
  });
});

// Step 4: Handle registration response
socket.on('registered', (data) => {
  console.log('✓ Registered as:', data.data.clientId);
});

// Step 5: Listen for messages
socket.on('message', (msg) => {
  console.log('📨 Message:', msg.message);
});

// Step 6: Handle errors
socket.on('connect_error', (error) => {
  console.error('Connection failed:', error.message);
});
```

---

## Browser Client Example

```html
<script src="https://cdn.socket.io/4.6.1/socket.io.min.js"></script>
<script>
  // Connect to WebSocket (root URL)
  const socket = io('http://localhost:3008');
  
  socket.on('connect', () => {
    socket.emit('register', {
      userId: 1,
      type: 'driver'
    });
  });
  
  socket.on('message', (msg) => {
    console.log('New message:', msg.message);
  });
</script>
```

---

## Debugging Checklist

✅ **Is the server running?**
```bash
npm start
# Output: 🚀 PubSub Server running on port 3008
```

✅ **Can you access the health endpoint?**
```bash
curl http://localhost:3008/health
# Should respond with {"status":"ok"}
```

✅ **Can you access server info?**
```bash
curl http://localhost:3008/
# Shows WebSocket URL and endpoints
```

✅ **Are you connecting to the correct URL?**
- ✓ `http://localhost:3008` (correct)
- ✗ `http://localhost:3008/register` (incorrect)
- ✗ `http://localhost:3008/subscribe` (incorrect)

✅ **Check browser console for errors:**
```javascript
// Set up before connecting
socket.on('connect_error', (error) => {
  console.error('Error:', error.message);
});
```

---

## Common Errors and Solutions

### Error: "socket hang up"
**Cause:** Trying to connect to a non-existent path like `/register`  
**Fix:** Connect to root: `io('http://localhost:3008')`

### Error: "Cannot GET /register"
**Cause:** Browser trying to HTTP GET `/register`  
**Fix:** Use WebSocket connection, not HTTP GET

### Error: "connection refused"
**Cause:** Server not running or wrong port  
**Fix:** Start server with `npm start`

### Error: "ECONNREFUSED"
**Cause:** Server not listening on port 3008  
**Fix:** Check port in .env file and start server

---

## Testing Commands

**Check if server is running:**
```bash
curl http://localhost:3008/health
```

**View server info:**
```bash
curl http://localhost:3008/
```

**See connected clients:**
```bash
curl http://localhost:3008/status
```

**Publish a message (once clients are registered):**
```bash
curl -X POST http://localhost:3008/publish \
  -H "Content-Type: application/json" \
  -d '{"message":"test","to":1,"type":"driver"}'
```

---

## Working Examples

### Option 1: Node.js Client
```bash
node client-example.js
```

### Option 2: Advanced Node.js Client
```bash
node advanced-client.js
```

### Option 3: Browser Client
```bash
open client-browser.html
# or in your browser: file:///path/to/client-browser.html
```

### Option 4: Integration Tests
```bash
node integration-test.js
```

---

## Summary

| Component | URL | Type |
|-----------|-----|------|
| **WebSocket Connection** | `http://localhost:3008` | Root path |
| **Register Event** | `socket.emit('register', {...})` | WebSocket event |
| **Publish Message** | `POST /publish` | HTTP POST |
| **Check Status** | `GET /status` | HTTP GET |

**Remember:** WebSocket connects to the **root URL**, registration happens via **event emit**, NOT HTTP.
