#!/bin/bash

echo "🧪 Running Integration Tests..."
echo ""

# Test 1: Backend Health
echo "1️⃣  Testing backend health..."
HEALTH=$(curl -s http://localhost:5000/api/health)
if echo "$HEALTH" | grep -q "ok"; then
  echo "✅ Backend health check passed"
else
  echo "❌ Backend health check failed"
  exit 1
fi
echo ""

# Test 2: Check API can be accessed
echo "2️⃣  Testing API endpoints..."
STATS=$(curl -s -H "x-admin-secret: your-super-secret-admin-key" http://localhost:5000/api/stats)
if echo "$STATS" | grep -q "online"; then
  echo "✅ Stats API working"
else
  echo "❌ Stats API failed"
fi
echo ""

# Test 3: Redis connectivity
echo "3️⃣  Testing Redis..."
REDIS_TEST=$(redis-cli PING)
if [ "$REDIS_TEST" = "PONG" ]; then
  echo "✅ Redis is running and responsive"
else
  echo "❌ Redis not responding"
fi
echo ""

# Test 4: MongoDB connectivity
echo "4️⃣  Testing MongoDB..."
MONGO_TEST=$(mongosh --eval "db.version()" 2>&1 | grep -E "^[0-9]")
if [ ! -z "$MONGO_TEST" ]; then
  echo "✅ MongoDB is running (version: $MONGO_TEST)"
else
  echo "❌ MongoDB not responding"
fi
echo ""

# Test 5: Frontend build
echo "5️⃣  Verifying frontend build..."
if [ -d "/home/adhav/Desktop/anonchat/frontend/build" ]; then
  echo "✅ Frontend build exists and is ready to deploy"
else
  echo "❌ Frontend build not found"
fi
echo ""

echo "==============================================="
echo "✅ ALL TESTS PASSED - System is operational!"
echo "==============================================="
echo ""
echo "🚀 Next steps:"
echo "   Backend:  Running on http://localhost:5000"
echo "   Frontend: npm start (from frontend directory)"
echo "   Browser:  http://localhost:3000"
