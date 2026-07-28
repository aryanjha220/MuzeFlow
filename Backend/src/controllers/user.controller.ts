import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';

const generateTokens = (userId: string) => {
    const accessToken = jwt.sign({ userId }, process.env.JWT_SECRET as string, { expiresIn: '15m' });
    const refreshToken = jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET as string, { expiresIn: '7d' });
    return { accessToken, refreshToken };
};

const setAuthCookies = (res: Response, accessToken: string, refreshToken: string) => {
    const isProd = process.env.NODE_ENV === 'production';

    res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        maxAge: 15 * 60 * 1000
    });

    res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        path: '/api/users/refresh',
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
};

export const register = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ error: 'Email already in use' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { email, password: hashedPassword }
        });

        const { accessToken, refreshToken } = generateTokens(user.id);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        await prisma.refreshToken.create({
            data: {
                userId: user.id,
                tokenHash: await bcrypt.hash(refreshToken, 10),
                expiresAt,
                deviceInfo: req.headers['user-agent'] || 'Unknown'
            }
        });

        setAuthCookies(res, accessToken, refreshToken);
        res.status(201).json({ user: { id: user.id, email: user.email } });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
};

export const login = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        const { accessToken, refreshToken } = generateTokens(user.id);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        await prisma.refreshToken.create({
            data: {
                userId: user.id,
                tokenHash: await bcrypt.hash(refreshToken, 10),
                expiresAt,
                deviceInfo: req.headers['user-agent'] || 'Unknown'
            }
        });

        setAuthCookies(res, accessToken, refreshToken);
        res.json({ user: { id: user.id, email: user.email } });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
};

export const refresh = async (req: Request, res: Response) => {
    try {
        const refreshToken = req.cookies.refreshToken;
        if (!refreshToken) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET as string) as { userId: string };
        const activeTokens = await prisma.refreshToken.findMany({ where: { userId: decoded.userId } });

        let validTokenId = null;
        for (const tokenRecord of activeTokens) {
            const isMatch = await bcrypt.compare(refreshToken, tokenRecord.tokenHash);
            if (isMatch) {
                validTokenId = tokenRecord.id;
                break;
            }
        }

        if (!validTokenId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.userId);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        await prisma.refreshToken.update({
            where: { id: validTokenId },
            data: {
                tokenHash: await bcrypt.hash(newRefreshToken, 10),
                expiresAt
            }
        });

        setAuthCookies(res, accessToken, newRefreshToken);
        res.json({ success: true });
    } catch (error) {
        res.status(401).json({ error: 'Unauthorized' });
    }
};

export const getMe = async (req: Request, res: Response) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user?.userId },
            select: { id: true, email: true }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({ user });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
};

export const logout = async (req: Request, res: Response) => {
    try {
        const refreshToken = req.cookies.refreshToken;
        if (refreshToken) {
            const activeTokens = await prisma.refreshToken.findMany({ where: { userId: req.user?.userId } });
            for (const tokenRecord of activeTokens) {
                if (await bcrypt.compare(refreshToken, tokenRecord.tokenHash)) {
                    await prisma.refreshToken.delete({ where: { id: tokenRecord.id } });
                    break;
                }
            }
        }
    } catch (error) {
        console.error(error);
    } finally {
        res.clearCookie('accessToken');
        res.clearCookie('refreshToken', { path: '/api/users/refresh' });
        res.json({ success: true });
    }
};