#!/bin/bash

# Test Script for PubSub Server
# Requires: curl, jq (optional for pretty printing)

SERVER="http://localhost:3008"
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}================================================${NC}"
echo -e "${BLUE}PubSub Server - HTTP API Test Script${NC}"
echo -e "${BLUE}================================================${NC}\n"

# Function to make POST request
post_request() {
  local endpoint=$1
  local data=$2
  local name=$3
  
  echo -e "${BLUE}Test: $name${NC}"
  echo "POST $endpoint"
  echo "Data: $data"
  echo ""
  
  response=$(curl -s -X POST "$SERVER$endpoint" \
    -H "Content-Type: application/json" \
    -d "$data")
  
  echo "Response:"
  if command -v jq &> /dev/null; then
    echo "$response" | jq '.'
  else
    echo "$response"
  fi
  echo ""
}

# Function to make GET request
get_request() {
  local endpoint=$1
  local name=$2
  
  echo -e "${BLUE}Test: $name${NC}"
  echo "GET $endpoint"
  echo ""
  
  response=$(curl -s -X GET "$SERVER$endpoint")
  
  echo "Response:"
  if command -v jq &> /dev/null; then
    echo "$response" | jq '.'
  else
    echo "$response"
  fi
  echo ""
}

# Check server health
echo -e "${GREEN}1. Health Check${NC}\n"
get_request "/health" "Server Health Check"

# Check status
echo -e "${GREEN}2. Server Status${NC}\n"
get_request "/status" "Check Connected Clients"

# Publish to unregistered driver
echo -e "${GREEN}3. Publish Message (Queued for Offline User)${NC}\n"
post_request "/publish" \
  '{"message":"delivery_route_updated","to":1,"type":"driver"}' \
  "Publish to Driver #1"

# Publish to unregistered warehouse
echo -e "${GREEN}4. Publish Message to Warehouse${NC}\n"
post_request "/publish" \
  '{"message":"inventory_updated","to":5,"type":"warehouse"}' \
  "Publish to Warehouse #5"

# Publish to unregistered client
echo -e "${GREEN}5. Publish Message to Client${NC}\n"
post_request "/publish" \
  '{"message":"order_confirmed","to":2,"type":"client"}' \
  "Publish to Client #2"

# Test error cases
echo -e "${GREEN}6. Error Cases${NC}\n"

echo -e "${RED}Test: Missing required fields${NC}"
echo "POST /publish"
echo "Data: {}"
echo ""
post_request "/publish" '{}' "Missing Required Fields"

echo -e "${RED}Test: Invalid type${NC}"
echo "This test requires WebSocket connection - use client example instead"
echo ""

# Check final status
echo -e "${GREEN}7. Final Status Check${NC}\n"
get_request "/status" "Check Final Status"

echo -e "${BLUE}================================================${NC}"
echo -e "${BLUE}Test Complete!${NC}"
echo -e "${BLUE}================================================${NC}\n"

echo -e "${GREEN}Next Steps:${NC}"
echo "1. Start a WebSocket client with: node client-example.js"
echo "2. Or open client-browser.html in your browser"
echo "3. Connect multiple clients to test real-time messaging"
echo ""
