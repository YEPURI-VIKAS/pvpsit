export const checkAndReleaseFacilities = async () => {
  // Can be implemented by the backend on a cron job or scheduled task.
  // For now, this is a no-op on the frontend.
};

const BASE_URL = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api';

const getHeaders = () => {
  const token = localStorage.getItem('jwt_token');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

async function fetchWithAuth(endpoint: string, options: RequestInit = {}) {
  const url = `${BASE_URL}${endpoint}`;
  
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getHeaders(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(errorData.message || `API error: ${response.status} ${response.statusText}`) as Error & {
      status?: number;
    };
    err.status = response.status;
    throw err;
  }

  // Handle empty responses (like 204 No Content)
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

export const api = {
  get<T>(endpoint: string): Promise<T> {
    return fetchWithAuth(endpoint, { method: 'GET' }) as Promise<T>;
  },

  post<T>(endpoint: string, body: any): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  patch<T>(endpoint: string, body: any): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  put<T>(endpoint: string, body: any): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  delete<T>(endpoint: string): Promise<T> {
    return fetchWithAuth(endpoint, { method: 'DELETE' }) as Promise<T>;
  },
};

export async function uploadImage(file: File, _bucket: string = 'facility-photos'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to process image file"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}
