export const checkAndReleaseFacilities = async () => {
  // Handled server-side dynamically by FacilityController on GET /api/facilities.
};

const BASE_URL = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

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

  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

export const api = {
  get<T>(endpoint: string): Promise<T> {
    return fetchWithAuth(endpoint, { method: 'GET' }) as Promise<T>;
  },

  post<T>(endpoint: string, body: unknown): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  patch<T>(endpoint: string, body: unknown): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  put<T>(endpoint: string, body: unknown): Promise<T> {
    return fetchWithAuth(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    }) as Promise<T>;
  },

  delete<T>(endpoint: string): Promise<T> {
    return fetchWithAuth(endpoint, { method: 'DELETE' }) as Promise<T>;
  },
};

export async function uploadImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only PNG, JPEG, WEBP, or GIF images are allowed.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image size must be 2 MB or less.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to process image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}
