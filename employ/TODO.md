# TODO: Implement App Name Tracking in Activity Sessions

## 1. Update ActivitySession Model
- [ ] Add `appName` field to PingSchema in models/ActivitySession.js

## 2. Update Client-Side Tracking
- [ ] Modify public/js/tracking.js to detect current app/website name and include in payload

## 3. Update Server-Side Handling
- [ ] Update config/socket.js to handle and store appName in activity pings

## 4. Update Dashboard Display
- [ ] Modify controllers/userController.js to include app activity in getUserActivity
- [ ] Update public/js/dashboard.js to display app activity in the activity list

## 5. Testing
- [x] Test the implementation to ensure app names are tracked and displayed correctly
