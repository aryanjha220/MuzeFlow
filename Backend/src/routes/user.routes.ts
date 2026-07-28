import { Router } from "express";
import { register, login, refresh, getMe, logout } from "../controllers/user.controller.js";
import { verifyJWT } from "../middleware/verifyJWT.js";
import { authLimiter } from "../middleware/rateLimiter.js";
const router = Router();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/refresh", refresh);
router.get("/me", verifyJWT, getMe);
router.post("/logout", verifyJWT, logout);

export default router;