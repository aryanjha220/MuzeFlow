import { Server as SocketIOServer } from 'socket.io';
import http from 'http';
import dotenv from "dotenv"
dotenv.config();
let io: SocketIOServer;

export const initSocket = (server: http.Server) => {
    io = new SocketIOServer(server, {
        cors: {
            origin: process.env.ORIGIN,
            credentials: true,
            methods: ["GET", "POST"]
        }
    });

    io.on('connection', (socket) => {
        console.log('A user connected to WebSockets:', socket.id);

        socket.on('disconnect', () => {
            console.log('A user disconnected');
        });
    });

    return io;
};

export const getIO = () => {
    if (!io) {
        throw new Error("Socket.io has not been initialized yet!");
    }
    return io;
};