import { Router } from "express";
import { getMySongs, createSong } from "../controllers/song.controller.js";
import { verifyJWT } from "../middleware/verifyJWT.js";

const router = Router();

router.use(verifyJWT);

router.get("/me", getMySongs);
router.post("/", createSong);

export default router;