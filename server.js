const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { WebcastPushConnection } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// تقديم ملفات الواجهة من مجلد public
app.use(express.static('public'));

// تخزين الاتصالات النشطة لكل مستخدم
const activeConnections = new Map();

io.on('connection', (socket) => {
    // انضمام الصفحة إلى غرفة خاصة بالمستخدم بناءً على التوكن
    socket.on('join-room', (token) => {
        socket.join(token);
    });

    // بدء الاتصال ببث تيك توك عند الضغط على زر "اتصال" من لوحة التحكم
    socket.on('start-tiktok', ({ token, username }) => {
        if (activeConnections.has(token)) {
            activeConnections.get(token).disconnect();
        }

        const tiktok = new WebcastPushConnection(username);

        tiktok.connect().then(() => {
            io.to(token).emit('status', { connected: true, msg: `تم الاتصال ببث @${username}` });
        }).catch(err => {
            io.to(token).emit('status', { connected: false, msg: `فشل الاتصال: تأكد أن البث مباشر الآن` });
        });

        // عند وصول هدية
        tiktok.on('gift', (data) => {
            if (data.giftType === 1 && !data.repeatEnd) return;

            io.to(token).emit('new-alert', {
                type: 'gift',
                user: data.nickname || data.uniqueId,
                giftName: data.giftName,
                count: data.repeatCount,
                image: data.giftPictureUrl
            });
        });

        // عند وصول متابعة جديدة
        tiktok.on('follow', (data) => {
            io.to(token).emit('new-alert', {
                type: 'follow',
                user: data.nickname || data.uniqueId
            });
        });

        activeConnections.set(token, tiktok);
    });

    // زر تجربة التنبيهات الوهمية
    socket.on('test-alert', (token) => {
        io.to(token).emit('new-alert', {
            type: 'gift',
            user: 'أحمد العراقي',
            giftName: 'أسد (Lion)',
            count: 1,
            image: ''
        });
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
