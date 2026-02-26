#!/bin/bash

# Quick Start Guide for PubSub Server with WebSocket

echo "🚀 PubSub Server - Quick Start Guide"
echo "===================================="
echo ""

# Check if RabbitMQ is running
echo "Checking RabbitMQ connection..."
timeout 2 bash -c 'cat < /dev/null > /dev/tcp/localhost/5672' && echo "✓ RabbitMQ is running" || echo "✗ RabbitMQ is not running"
echo ""

# Start options
echo "Choose an option:"
echo "1. Start server (requires RabbitMQ running)"
echo "2. Start with Docker Compose (includes RabbitMQ)"
echo "3. Run Node.js client example"
echo "4. Open browser client (requires running server)"
echo ""

read -p "Enter your choice (1-4): " choice

case $choice in
  1)
    echo "Starting PubSub Server..."
    npm start
    ;;
  2)
    echo "Starting with Docker Compose..."
    docker-compose up
    ;;
  3)
    echo "Running Node.js client example..."
    npm install socket.io-client 2>/dev/null
    node client-example.js
    ;;
  4)
    echo "Opening browser client..."
    if command -v open &> /dev/null; then
      open client-browser.html
    elif command -v xdg-open &> /dev/null; then
      xdg-open client-browser.html
    else
      echo "Please open client-browser.html in your browser manually"
    fi
    ;;
  *)
    echo "Invalid choice"
    exit 1
    ;;
esac
