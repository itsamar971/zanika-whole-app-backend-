# Zanika API Usage Migration Guide

This guide provides examples of how to interact with the Zanika backend using the Supabase client and Edge Functions.

## 1. Authentication

```javascript
// Sign up a customer
const { data, error } = await supabase.auth.signUp({
  email: 'customer@example.com',
  password: 'securePassword123',
  options: {
    data: {
      name: 'John Doe',
      role: 'CUSTOMER'
    }
  }
});
```

## 2. Pickup Lifecycle

### Create a Pickup
```javascript
const { data, error } = await supabase.functions.invoke('create_pickup', {
  body: {
    customer_id: 'user-uuid',
    address_id: 'address-uuid',
    address_json: { street: '123 Main St', city: 'Bangalore' },
    waste_categories: ['PAPER', 'PLASTIC'],
    scheduled_date: '2024-03-10',
    time_slot: 'MORNING'
  }
});
```

### Agent: Update Location
```javascript
const { data, error } = await supabase.functions.invoke('update_agent_location', {
  body: {
    agent_id: 'agent-uuid',
    lat: 12.9716,
    lng: 77.5946
  }
});
```

### Agent: Mark Collected
```javascript
const { data, error } = await supabase.functions.invoke('mark_pickup_collected', {
  body: {
    pickup_id: 'pickup-uuid',
    agent_id: 'agent-uuid',
    waste_weight_kg: 5.5,
    waste_photo_url: 'https://.../photo.jpg'
  }
});
```

### Recycler: Confirm Handoff
```javascript
const { data, error } = await supabase.functions.invoke('confirm_recycler_handoff', {
  body: {
    pickup_id: 'pickup-uuid',
    recycler_id: 'recycler-uuid'
  }
});
```

## 3. Realtime Tracking

```javascript
// Subscribe to pickup updates (Customer side)
supabase
  .channel('pickup-updates')
  .on('postgres_changes', {
    event: 'UPDATE',
    schema: 'public',
    table: 'pickups',
    filter: `id=eq.${pickupId}`
  }, (payload) => {
    console.log('Update received!', payload.new);
  })
  .subscribe();

// Subscribe to agent location (Customer side)
supabase
  .channel('agent-location')
  .on('postgres_changes', {
    event: 'UPDATE',
    schema: 'public',
    table: 'agents',
    filter: `id=eq.${agentId}`
  }, (payload) => {
    console.log('Agent is moving:', payload.new.location);
  })
  .subscribe();
```
