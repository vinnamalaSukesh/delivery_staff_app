const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.deliverytemplate.shop'
// const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '')

const getLanguage = () => Intl.DateTimeFormat().resolvedOptions().locale || "en"

const api = async (url, method = "GET", payload, token) => {
  const headers = {
    "Content-Type": "application/json",
    "Accept-Language": getLanguage(),
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`
  }

  const response = await fetch(`${BASE_URL}${url}`, {
    method,
    headers,
    body: payload ? JSON.stringify(payload) : undefined,
  })

  const data = await response.json()

  if (!response.ok) {
    const error = new Error(data?.detail || data?.message || "Something went wrong")
    error.status = response.status
    throw error
  }

  return data
}

export default api