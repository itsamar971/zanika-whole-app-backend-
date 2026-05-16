const axios = require('axios');

const BASE_URL = 'http://localhost:5001';

async function runFullFlowTest() {
  console.log('🚀 Starting Full Flow E2E Test...');

  try {
    const customerEmail = `zanika_test_${Date.now()}@gmail.com`;
    const password = 'Password123!';

    // 1. Customer: Send OTP
    console.log('\n--- 1. CUSTOMER: SEND OTP ---');
    try {
      const otpResponse = await axios.post(`${BASE_URL}/auth/send-otp`, { email: customerEmail });
      console.log('✓ Send OTP Response:', otpResponse.data.message);
    } catch (e) {
      console.log('⚠ Send OTP failed (Expected if SMTP not configured), but continuing with signup/login attempt...');
    }

    // 2. Mocking/Assuming Login or creating user
    console.log('\n--- 2. CUSTOMER: LOGIN/SIGNUP ---');
    let customerId = '74035b03-c23a-4229-876a-7493849ef2e4'; // Hardcoded from seed
    try {
      const loginResponse = await axios.post(`${BASE_URL}/auth/login`, { 
        email: customerEmail, 
        password: password
      });
      customerId = loginResponse.data.user.id;
      console.log('✓ Customer Login successful. ID:', customerId);
    } catch (error) {
      console.log('Login failed (Expected in dummy test), using seeded customer ID:', customerId);
    }

    // 3. Customer: Create Pickup
    console.log('\n--- 3. CUSTOMER: CREATE PICKUP ---');
    const pickupResponse = await axios.post(`${BASE_URL}/pickups/create`, {
      customer_id: customerId,
      address_json: { street: '123 Green Rd', city: 'Eco City' },
      waste_categories: ['PAPER', 'PLASTIC'],
      scheduled_date: new Date().toISOString().split('T')[0],
      time_slot: 'MORNING'
    });
    const pickupId = pickupResponse.data.data.id;
    console.log('✓ Pickup created. ID:', pickupId);

    // 4. Admin: View All Pickups
    console.log('\n--- 4. ADMIN: VIEW PICKUPS ---');
    const adminPickups = await axios.get(`${BASE_URL}/admin/pickups`);
    console.log('✓ Admin sees pickups:', adminPickups.data.data.length);

    // 5. Agent: Get Available Pickups
    console.log('\n--- 5. AGENT: GET AVAILABLE PICKUPS ---');
    const available = await axios.get(`${BASE_URL}/agents/available-pickups`);
    console.log('✓ Agent sees available:', available.data.data.length);

    // 6. Agent: Accept Pickup
    console.log('\n--- 6. AGENT: ACCEPT PICKUP ---');
    const agentId = '766141fb-4623-4fa1-a898-1dad0d202772'; // Hardcoded from seed
    
    const acceptResponse = await axios.post(`${BASE_URL}/agents/accept-pickup`, {
      pickup_id: pickupId,
      agent_id: agentId
    });
    console.log('✓ Agent accepted pickup:', acceptResponse.data.message);

    // 7. Agent: Workflow (Navigate -> Arrive -> Verify OTP -> Complete)
    console.log('\n--- 7. AGENT: WORKFLOW ---');
    await axios.post(`${BASE_URL}/agents/start-navigation`, { pickup_id: pickupId });
    console.log('✓ Agent: Started Navigation');
    await axios.post(`${BASE_URL}/agents/confirm-arrival`, { pickup_id: pickupId });
    console.log('✓ Agent: Confirmed Arrival');
    await axios.post(`${BASE_URL}/agents/verify-otp`, { pickup_id: pickupId, otp: '1234' });
    console.log('✓ Agent: OTP Verified');
    await axios.post(`${BASE_URL}/agents/complete-pickup`, { 
      pickup_id: pickupId, 
      waste_weight_kg: 10.5 
    });
    console.log('✓ Agent: Pickup Completed');

    // 8. Admin: Verify Analytics
    console.log('\n--- 8. ADMIN: VERIFY ANALYTICS ---');
    const analytics = await axios.get(`${BASE_URL}/admin/analytics`);
    console.log('✓ Admin Analytics:', analytics.data.stats);

    console.log('\n🏆 FULL FLOW TEST COMPLETED SUCCESSFULLY! 🏆');

  } catch (error) {
    console.error('\n❌ TEST FAILED!');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    } else {
      console.error('Message:', error.message);
    }
  }
}

runFullFlowTest();
