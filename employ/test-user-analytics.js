const axios = require('axios');
const fs = require('fs');

async function testUserAnalyticsFeature() {
    console.log('Testing User Analytics Feature...');

    // Test 1: Check if user-analytics.html file exists
    try {
        if (fs.existsSync('./public/user-analytics.html')) {
            console.log('✓ user-analytics.html file exists');
        } else {
            console.log('✗ user-analytics.html file does not exist');
            return;
        }
    } catch (err) {
        console.log('✗ Error checking user-analytics.html:', err.message);
        return;
    }

    // Test 2: Check if admin.html has the viewUserAnalytics function
    try {
        const adminHtml = fs.readFileSync('./public/admin.html', 'utf8');
        if (adminHtml.includes('viewUserAnalytics')) {
            console.log('✓ viewUserAnalytics function found in admin.html');
        } else {
            console.log('✗ viewUserAnalytics function not found in admin.html');
        }

        if (adminHtml.includes('onclick="viewUserAnalytics')) {
            console.log('✓ View button with viewUserAnalytics onclick found');
        } else {
            console.log('✗ View button with viewUserAnalytics onclick not found');
        }
    } catch (err) {
        console.log('✗ Error reading admin.html:', err.message);
    }

    // Test 3: Test API endpoints (assuming server is running)
    try {
        // First, try to login as admin to get token
        const loginResponse = await axios.post('http://localhost:4000/api/auth/login', {
            email: 'admin@example.com',
            password: 'admin123'
        });

        if (loginResponse.status === 200 && loginResponse.data.token) {
            const token = loginResponse.data.token;
            console.log('✓ Admin login successful');

            // Test users summary endpoint
            const summaryResponse = await axios.get('http://localhost:4000/api/admin/users/summary', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (summaryResponse.status === 200) {
                console.log('✓ /api/admin/users/summary endpoint works');
                console.log(`  - Returned ${summaryResponse.data.length} users`);
            } else {
                console.log('✗ /api/admin/users/summary endpoint failed');
            }

            // Test users list endpoint
            const usersResponse = await axios.get('http://localhost:4000/api/admin/users?page=1&limit=10', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (usersResponse.status === 200) {
                console.log('✓ /api/admin/users endpoint works');
                console.log(`  - Returned ${usersResponse.data.users ? usersResponse.data.users.length : 0} users`);
            } else {
                console.log('✗ /api/admin/users endpoint failed');
            }

        } else {
            console.log('✗ Admin login failed - cannot test API endpoints');
        }

    } catch (err) {
        console.log('✗ Error testing API endpoints:', err.message);
        console.log('  (This might be expected if server is not running or admin user doesn\'t exist)');
    }

    console.log('\nUser Analytics Feature Testing Complete!');
}

testUserAnalyticsFeature();
