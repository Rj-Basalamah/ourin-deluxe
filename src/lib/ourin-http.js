import { request } from 'undici'
const REQUEST_TIMEOUT = 60_000

function logUrl(url) {
    try {
        const u = new URL(url)
        return u.host + u.pathname
    } catch {
        return String(url).split("?")[0]
    }
}

async function f(url, responseType = "json", method = "GET", headers = {}, body = null) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

    try {
        const response = await request(url, {
            method,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                ...headers
            },
            body,
            signal: controller.signal
        })

        if (response.statusCode >= 400) {
            await response.body.dump()
            console.error(`[HTTP] f ${method} ${logUrl(url)} -> HTTP ${response.statusCode}`)
            return null
        }

        if (responseType === "json") return await response.body.json()
        if (responseType === "text") return await response.body.text()
        if (responseType === "arrayBuffer") return await response.body.arrayBuffer()
        if (responseType === "buffer") return Buffer.from(await response.body.arrayBuffer())

        await response.body.dump()
        return null
    } catch (error) {
        console.error(`[HTTP] f ${method} ${logUrl(url)} -> ${controller.signal.aborted ? "timeout" : (error.code || error.message)}`)
        return null
    } finally {
        clearTimeout(timeoutId)
    }
}

export { f }