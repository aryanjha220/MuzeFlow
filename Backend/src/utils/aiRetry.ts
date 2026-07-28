export async function withAiRetry<T>(apiCall: () => Promise<T>, agentName: string): Promise<T> {
    const maxRetries = 4;
    let attempt = 0;

    while (attempt < maxRetries) {
        try {
            return await apiCall();
        } catch (error: any) {
            attempt++;
            if ((error.status === 503 || error.status === 429) && attempt < maxRetries) {
                const waitTime = attempt * 30000;
                console.log(`[${agentName}] ⚠️ API Busy (${error.status}). Retrying in ${waitTime / 1000}s (Attempt ${attempt}/${maxRetries})...`);

                await new Promise(resolve => setTimeout(resolve, waitTime));
            } else {
                throw error;
            }
        }
    }
    throw new Error(`[${agentName}] Failed after ${maxRetries} attempts.`);
}