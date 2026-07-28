import Router from "express"
import { generateMidiAudio, getSongData } from "../controllers/audio.controller.js"
const router = Router()

router.get('/songs/:id/midi', generateMidiAudio);
router.get('/songs', getSongData);
export default router;