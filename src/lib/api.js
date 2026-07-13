const BASE_URL = "https://food-delivery-backend-m27l.onrender.com"

const api = async (url, method = "GET", payload) => {
  const response = await fetch(`${BASE_URL}${url}`, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: payload ? JSON.stringify(payload) : undefined,
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data?.message || "Something went wrong")
  }

  return data
}

export default api