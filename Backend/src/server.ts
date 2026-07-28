import 'dotenv/config';
import server from "./app.js"

import { initSocket } from "./socket.js";
initSocket(server);
const PORT = process.env.PORT;
server.listen(PORT, () => {
    console.log(`Server is listening on the port ${PORT}`)
})