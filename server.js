const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors'); 
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

// Database Connection
mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 5000,
})
    .then(() => console.log("✅ SmartBite Database Connected Successfully!"))
    .catch((err) => console.log("❌ MongoDB Connection Error: ", err.message));

// Handle connection errors after initial connection
mongoose.connection.on('error', (err) => {
    console.log("❌ MongoDB Error: ", err.message);
});


// USER SCHEMA
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, required: true } 
});
const User = mongoose.model('User', userSchema);


// ORDER SCHEMA
const orderSchema = new mongoose.Schema({
    items: [{
        name: String,
        qty: Number,
        price: Number
    }],
    total: Number,
    restaurant: { type: String, required: true }, // Add restaurant field
    customer: {
        name: String,
        phone: String,
        address: String
    },
    payment: String,
    schedule: {
        date: String,
        time: String
    },
    status: { type: String, default: 'Pending' },
    createdAt: { type: Date, default: Date.now }
});

const Order = mongoose.model('Order', orderSchema);


// REGISTER
app.post('/api/register', async (req, res) => {
    try {

        const { username, password, role } = req.body;

        const newUser = new User({ username, password, role });

        await newUser.save();

        res.status(201).json({ message: "User Registered!" });

    } catch (err) {

        res.status(400).json({ error: "User already exists!" });

    }
});


// LOGIN
app.post('/api/login', async (req, res) => {
    try {

        const { username, password, role: requestedRole } = req.body;

        // -----------------------------
        // 1. Hardcoded system users (demo)
        // -----------------------------
        // Super admin (demo): use this if you don't want to seed the DB
        if (username === 'admin' && password === 'admin') {
            const response = {
                message: "Login Successful",
                role: 'super_admin'
            };
            if (requestedRole && requestedRole !== response.role) {
                return res.status(401).json({ message: "Invalid credentials for selected role" });
            }
            return res.status(200).json(response);
        }

        // Restaurant owner creds (hardcoded for demo)
        const restaurantCredentials = {
            'spice_garden_owner': { password: 'spice123', restaurant: 'Spice Garden' },
            'pizza_hub_owner': { password: 'pizza123', restaurant: 'Pizza Hub' },
            'the_baker_owner': { password: 'bake123', restaurant: 'The Baker' }
        };

        if (restaurantCredentials[username] && restaurantCredentials[username].password === password) {
            const response = {
                message: "Restaurant Login Successful",
                role: `restaurant_${restaurantCredentials[username].restaurant.toLowerCase().replace(/\s+/g, '_')}`,
                restaurant: restaurantCredentials[username].restaurant
            };
            if (requestedRole && requestedRole !== response.role) {
                return res.status(401).json({ message: "Invalid credentials for selected role" });
            }
            return res.status(200).json(response);
        }

        // -----------------------------
        // 2. Database-backed users
        // -----------------------------
        const user = await User.findOne({ username, password });

        if (user) {
            if (requestedRole && requestedRole !== user.role) {
                return res.status(401).json({ message: "Invalid credentials for selected role" });
            }

            let response = {
                message: "Login Successful",
                role: user.role
            };

            // If it's a restaurant role, extract restaurant name
            if (user.role && user.role.startsWith('restaurant_')) {
                const restaurantName = user.role.replace('restaurant_', '').replace(/_/g, ' ');
                response.restaurant = restaurantName;
            }

            return res.status(200).json(response);
        }

        res.status(401).json({ message: "Invalid Credentials" });

    } catch (err) {

        console.error("Login error:", err);
        res.status(500).json({ error: "Server Error" });

    }
});


// CREATE ORDER
app.post('/api/orders', async (req, res) => {
    try {

        const newOrder = new Order(req.body);

        await newOrder.save();

        res.status(201).json({
            message: 'Order placed',
            order: newOrder
        });

    } catch (err) {

        console.error('Error creating order:', err);

        res.status(500).json({
            error: 'Unable to create order'
        });

    }
});


// ADMIN VIEW ORDERS
app.get('/api/orders', async (req, res) => {

    try {

        const orders = await Order.find().sort({ createdAt: -1 });

        res.json(orders);

    } catch (err) {

        console.error('Error fetching orders:', err);

        res.status(500).json({
            error: 'Unable to fetch orders'
        });

    }

});


// UPDATE ORDER STATUS
app.patch('/api/orders/:id', async (req, res) => {

    try {

        const { status } = req.body;

        const updatedOrder = await Order.findByIdAndUpdate(
            req.params.id,
            { status: status },
            { new: true }
        );

        if (!updatedOrder) {

            return res.status(404).json({
                error: "Order not found"
            });

        }

        res.json({
            message: "Order status updated successfully",
            order: updatedOrder
        });

    } catch (err) {

        console.error("Error updating order:", err);

        res.status(500).json({
            error: "Unable to update order"
        });

    }

});


// CUSTOMER ORDER HISTORY / TRACKING
app.get('/api/orders/customer/:phone', async (req, res) => {

    try {

        const phone = req.params.phone;

        if (!phone) {
            return res.status(400).json({
                error: "Phone number required"
            });
        }

        const orders = await Order.find({
            "customer.phone": phone
        }).sort({ createdAt: -1 });

        res.json(orders);

    } catch (err) {

        console.error("Error fetching customer orders:", err);

        res.status(500).json({
            error: "Unable to fetch customer orders"
        });

    }

});


// RESTAURANT ORDER MANAGEMENT
app.get('/api/orders/restaurant/:restaurantName', async (req, res) => {

    try {

        const restaurantName = req.params.restaurantName;

        if (!restaurantName) {
            return res.status(400).json({
                error: "Restaurant name required"
            });
        }

        const orders = await Order.find({
            restaurant: restaurantName
        }).sort({ createdAt: -1 });

        res.json(orders);

    } catch (err) {

        console.error("Error fetching restaurant orders:", err);

        res.status(500).json({
            error: "Unable to fetch restaurant orders"
        });

    }

});


// TEST ORDER
app.post('/api/orders/test', async (req, res) => {

    try {

        const sample = new Order({
            items: [{ name: 'Sample Item', qty: 1, price: 50 }],
            total: 50,
            customer: {
                name: 'Test User',
                phone: '000',
                address: 'Nowhere'
            },
            payment: 'COD',
            schedule: {
                date: 'Today',
                time: 'Now'
            }
        });

        await sample.save();

        res.json({
            message: 'Sample order created',
            order: sample
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: 'Test order failed'
        });

    }

});


// SERVE FRONTEND
app.use(express.static(__dirname));


// SERVER START
const PORT = 5000;

const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📍 API available at http://localhost:${PORT}`);
});