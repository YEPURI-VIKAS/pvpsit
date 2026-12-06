export interface ApiUser {
  id: string | number;
  email: string;
  fullName: string;
  role: string;
  avatarUrl?: string;
  avatar_url?: string;
  createdAt?: string | null;
  lastLogin?: string | null;
}

export interface FacilityItem {
  id: string;
  name: string;
  type: string;
  capacity: number;
  status: string;
  equipment: string[];
  image?: string;
}

export interface AssetItem {
  id: string;
  name: string;
  category: string;
  location: string;
  status: string;
  purchaseDate: string;
  image?: string;
}

export interface TicketItem {
  id: string;
  title: string;
  location: string;
  priority: string;
  status: string;
  date: string;
  assignedTo: string;
}

export interface BookingItem {
  id: string | number;
  title: string;
  time: string;
  location: string;
  organizer: string;
  organizerEmail?: string;
  status: string;
  facilityId?: string | null;
  assetId?: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
}
