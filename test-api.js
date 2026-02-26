// Simple test script to demonstrate API usage
const API_BASE = 'http://localhost:3008';

// Helper function for API calls
async function apiCall(method, endpoint, data = null) {
  try {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (data) options.body = JSON.stringify(data);

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    const result = await response.json();
    
    console.log(`\n${method} ${endpoint}`);
    console.log('Response:', JSON.stringify(result, null, 2));
    return result;
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Test scenarios
async function runTests() {
  console.log('=== PubSub Server Test Suite ===\n');

  // Test 1: Health check
  console.log('Test 1: Health Check');
  await apiCall('GET', '/health');

  // Test 2: Register driver
  console.log('\n\nTest 2: Register Driver Client');
  await apiCall('POST', '/register', {
    userId: 1,
    type: 'driver'
  });

  // Test 3: Register warehouse
  console.log('\n\nTest 3: Register Warehouse Client');
  await apiCall('POST', '/register', {
    userId: 5,
    type: 'warehouse'
  });

  // Test 4: Register client
  console.log('\n\nTest 4: Register Client Type');
  await apiCall('POST', '/register', {
    userId: 2,
    type: 'client'
  });

  // Test 5: Publish message to driver
  console.log('\n\nTest 5: Publish Message to Driver');
  await apiCall('POST', '/publish', {
    message: 'delivery_route_updated',
    to: 1,
    type: 'driver'
  });

  // Test 6: Publish message to warehouse
  console.log('\n\nTest 6: Publish Message to Warehouse');
  await apiCall('POST', '/publish', {
    message: 'inventory_updated',
    to: 5,
    type: 'warehouse'
  });

  // Test 7: Check status
  console.log('\n\nTest 7: Check Server Status');
  await apiCall('GET', '/status');

  // Test 8: Try to publish to unregistered client
  console.log('\n\nTest 8: Publish to Unregistered Client (should fail)');
  await apiCall('POST', '/publish', {
    message: 'test_message',
    to: 999,
    type: 'driver'
  });

  // Test 9: Invalid registration type
  console.log('\n\nTest 9: Invalid Type Registration (should fail)');
  await apiCall('POST', '/register', {
    userId: 10,
    type: 'invalid'
  });

  console.log('\n\n=== Tests Complete ===');
}

// Run tests if script is executed directly
if (typeof window === 'undefined') {
  // Node.js environment
  console.log('Note: Run this in a browser console or install node-fetch\n');
} else {
  // Browser environment
  runTests();
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { apiCall, runTests };
}
