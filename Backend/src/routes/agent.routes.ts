import Router from "express"
import { generateMelodyController } from '../controllers/agent.controller.js'
import { editSongController } from '../agents/EditAgent.js';
import { verifyJWT } from "../middleware/verifyJWT.js"
import { validateGeneration } from "../middleware/validate.js";
import { aiGenerationLimiter } from "../middleware/rateLimiter.js";
const router = Router();

router.post("/generate-music", verifyJWT, generateMelodyController);

router.post(
    "/generate-music",
    aiGenerationLimiter,
    validateGeneration,
    generateMelodyController
);

router.post("/remix-music", editSongController);
export default router