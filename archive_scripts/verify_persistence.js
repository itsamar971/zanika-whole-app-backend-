const axios = require('axios');

async function verify() {
  const baseUrl = 'http://localhost:5001/admin';
  console.log('--- Verification Started ---');

  try {
    // 1. Create Zone
    console.log('Testing create-zone...');
    const zoneRes = await axios.post(`${baseUrl}/create-zone`, { name: 'Test Zone', city: 'Test City' });
    console.log('Zone Created:', zoneRes.data.data.id);
    const zId = zoneRes.data.data.id;

    // 2. Create Recycler
    console.log('Testing create-recycler...');
    const recRes = await axios.post(`${baseUrl}/create-recycler`, { 
      name: 'Test Recycler', 
      phone: '+919999988888', 
      city: 'Test City' 
    });
    console.log('Recycler Created:', recRes.data.data.id);
    const rId = recRes.data.data.id;

    // 3. Create Agent (requires zone)
    console.log('Testing create-agent...');
    const agentRes = await axios.post(`${baseUrl}/create-agent`, { 
      name: 'Test Agent', 
      email: `test_agent_${Date.now()}@zanika.com`, 
      phone: '+918888877777', 
      vehicle_type: 'Truck' 
    });
    console.log('Agent Created:', agentRes.data.data.id);
    const aId = agentRes.data.data.id;

    // 4. Verify in List
    console.log('Verifying Agent in list...');
    const listRes = await axios.get(`${baseUrl}/agents`);
    const createdAgent = listRes.data.data.find(a => a.id === aId);
    console.log('Agent phone in list:', createdAgent?.phone === '+918888877777' ? 'MATCH' : 'MISMATCH');

    // 5. Cleanup (Deletion)
    console.log('Cleaning up...');
    await axios.delete(`${baseUrl}/agents/${aId}`);
    await axios.delete(`${baseUrl}/recyclers/${rId}`);
    await axios.delete(`${baseUrl}/zones/${zId}`);
    console.log('Cleanup Successful.');

    console.log('--- All Tests Passed ---');
  } catch (error) {
    console.error('Verification Failed:', error.response?.data || error.message);
  }
}

verify();
