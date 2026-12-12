export interface TourInquiry {
  id?: string;
  propertyId: string;
  propertyTitle: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  tourType: 'virtual-3d' | 'in-person' | 'architectural-consultation';
  preferredDate: string;
  message: string;
  status: 'pending' | 'confirmed' | 'completed';
  createdAt: string;
  intent?: 'sell' | 'buy' | 'general';
  location?: string;
  propertySpec?: string;
  source?: 'contact-section' | 'property-page' | 'modal';
}
