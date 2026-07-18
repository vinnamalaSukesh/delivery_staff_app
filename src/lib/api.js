// const BASE_URL = "https://food-delivery-backend-m27l.onrender.com"
const BASE_URL = 'http://localhost:8000'

const api = async (url, method = "GET", payload, token) => {
  const headers = {
    "Content-Type": "application/json",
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