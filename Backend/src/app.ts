import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import cookieParser from 'cookie-parser';

const { Pool } = pg;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });

const app = express();

console.log(process.env.ORIGIN);
app.use(cors({
    origin: process.env.ORIGIN,
    credentials: true
}));
app.use(cookieParser());
app.use(express.json());

const server = http.createServer(app);

app.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'MuzeFlow backend is running!' });
});

app.get('/api/test-db', async (req, res) => {
    try {
        const users = await prisma.user.findMany();
        res.json({ message: 'Database connected successfully!', users });
    } catch (error) {
        console.error("Database error:", error);
        res.status(500).json({ error: 'Failed to connect to the database' });
    }
});

import agentRouter from "./routes/agent.routes.js"
import audioRouter from "./routes/audio.routes.js"
import userRouter from "./routes/user.routes.js"
import songRouter from "./routes/song.routes.js"
app.use('/api', agentRouter);
app.use("/api", audioRouter);
app.use('/api/users', userRouter);
app.use('/api/songs', songRouter)
export default server;